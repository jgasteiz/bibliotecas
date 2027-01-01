#!/bin/bash
set -euo pipefail

REGION=eu-west-1
ACCOUNT=437435811339
NAME=bibliotecas-catalogue-refresh
VPC_NAME=bibliotecas-refresh
CLUSTER=bibliotecas-refresh
LOG_GROUP=/bibliotecas/catalogue-refresh
BRANCH_ARN="arn:aws:amplifygen3:${REGION}:${ACCOUNT}:app/bibliotecas-gasteiz/environment/production/branch/production"
TASK_ROLE=bibliotecas-catalogue-refresh-task
EXEC_ROLE=bibliotecas-catalogue-refresh-execution
SCHEDULER_ROLE=bibliotecas-catalogue-refresh-scheduler
RUN=0
SCHEDULE=0

for arg in "$@"; do
  case "$arg" in
    --run) RUN=1 ;;
    --schedule) SCHEDULE=1 ;;
    *) echo "usage: ops/refresh/deploy.sh [--run] [--schedule]" >&2; exit 2 ;;
  esac
done

caller=$(aws sts get-caller-identity --query Arn --output text)
case "$caller" in
  *":user/bibliotecas-deploy")
    echo "bibliotecas-deploy can deploy the app. This job needs an identity that can create the task." >&2
    exit 1
    ;;
esac

if ! docker info >/dev/null 2>&1; then
  export DOCKER_HOST="unix://${HOME}/.colima/default/docker.sock"
  docker info >/dev/null
fi

root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

trust() {
  local service=$1
  cat > "$work/trust-${service}.json" <<EOF
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"${service}.amazonaws.com"},"Action":"sts:AssumeRole"}]}
EOF
}

ensure_role() {
  local name=$1 service=$2
  if ! aws iam get-role --role-name "$name" >/dev/null 2>&1; then
    trust "$service"
    aws iam create-role --role-name "$name" --assume-role-policy-document "file://${work}/trust-${service}.json" >/dev/null
  fi
}

ensure_role "$TASK_ROLE" ecs-tasks
ensure_role "$EXEC_ROLE" ecs-tasks
ensure_role "$SCHEDULER_ROLE" scheduler

cat > "$work/task-policy.json" <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "MintRelayToken",
      "Effect": "Allow",
      "Action": "signin:CreateOAuth2Token",
      "Resource": "*"
    },
    {
      "Sid": "ConnectProductionBranch",
      "Effect": "Allow",
      "Action": "amplifygen3:Connect",
      "Resource": "${BRANCH_ARN}"
    }
  ]
}
EOF
aws iam put-role-policy --role-name "$TASK_ROLE" --policy-name CatalogueRefresh --policy-document "file://${work}/task-policy.json"

if ! aws iam list-attached-role-policies --role-name "$EXEC_ROLE" --query "AttachedPolicies[?PolicyArn=='arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy']" --output text | grep -q .; then
  aws iam attach-role-policy --role-name "$EXEC_ROLE" --policy-arn arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy
fi

cat > "$work/scheduler-policy.json" <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "ecs:RunTask",
      "Resource": "arn:aws:ecs:${REGION}:${ACCOUNT}:task-definition/${NAME}:*",
      "Condition": {"ArnEquals": {"ecs:cluster": "arn:aws:ecs:${REGION}:${ACCOUNT}:cluster/${CLUSTER}"}}
    },
    {
      "Effect": "Allow",
      "Action": "iam:PassRole",
      "Resource": [
        "arn:aws:iam::${ACCOUNT}:role/${TASK_ROLE}",
        "arn:aws:iam::${ACCOUNT}:role/${EXEC_ROLE}"
      ],
      "Condition": {"StringEquals": {"iam:PassedToService": "ecs-tasks.amazonaws.com"}}
    }
  ]
}
EOF
aws iam put-role-policy --role-name "$SCHEDULER_ROLE" --policy-name RunCatalogueRefresh --policy-document "file://${work}/scheduler-policy.json"

echo "preparing the refresh network"
vpc=$(aws ec2 describe-vpcs --region "$REGION" --filters Name=tag:Name,Values="$VPC_NAME" --query 'Vpcs[0].VpcId' --output text)
if [ "$vpc" = "None" ]; then
  vpc=$(aws ec2 create-vpc --region "$REGION" --cidr-block 10.42.0.0/16 --query 'Vpc.VpcId' --output text)
  aws ec2 create-tags --region "$REGION" --resources "$vpc" --tags Key=Name,Value="$VPC_NAME"
fi
aws ec2 modify-vpc-attribute --region "$REGION" --vpc-id "$vpc" --enable-dns-support '{"Value":true}'
aws ec2 modify-vpc-attribute --region "$REGION" --vpc-id "$vpc" --enable-dns-hostnames '{"Value":true}'

igw=$(aws ec2 describe-internet-gateways --region "$REGION" --filters Name=attachment.vpc-id,Values="$vpc" --query 'InternetGateways[0].InternetGatewayId' --output text)
if [ "$igw" = "None" ]; then
  igw=$(aws ec2 create-internet-gateway --region "$REGION" --query 'InternetGateway.InternetGatewayId' --output text)
  aws ec2 attach-internet-gateway --region "$REGION" --internet-gateway-id "$igw" --vpc-id "$vpc"
  aws ec2 create-tags --region "$REGION" --resources "$igw" --tags Key=Name,Value="$VPC_NAME"
fi

route_table=$(aws ec2 describe-route-tables --region "$REGION" --filters Name=vpc-id,Values="$vpc" Name=association.main,Values=true --query 'RouteTables[0].RouteTableId' --output text)
if ! aws ec2 describe-route-tables --region "$REGION" --route-table-ids "$route_table" --query 'RouteTables[0].Routes[?DestinationCidrBlock==`0.0.0.0/0`]' --output text | grep -q .; then
  aws ec2 create-route --region "$REGION" --route-table-id "$route_table" --destination-cidr-block 0.0.0.0/0 --gateway-id "$igw" >/dev/null
fi

ensure_subnet() {
  local name=$1 az=$2 cidr=$3
  local id
  id=$(aws ec2 describe-subnets --region "$REGION" --filters Name=vpc-id,Values="$vpc" Name=tag:Name,Values="$name" --query 'Subnets[0].SubnetId' --output text)
  if [ "$id" = "None" ]; then
    id=$(aws ec2 create-subnet --region "$REGION" --vpc-id "$vpc" --availability-zone "$az" --cidr-block "$cidr" --query 'Subnet.SubnetId' --output text)
    aws ec2 create-tags --region "$REGION" --resources "$id" --tags Key=Name,Value="$name" >/dev/null
    aws ec2 modify-subnet-attribute --region "$REGION" --subnet-id "$id" --map-public-ip-on-launch >/dev/null
  fi
  echo "$id"
}

subnet_a=$(ensure_subnet bibliotecas-refresh-a eu-west-1a 10.42.1.0/24)
subnet_b=$(ensure_subnet bibliotecas-refresh-b eu-west-1b 10.42.2.0/24)

sg=$(aws ec2 describe-security-groups --region "$REGION" --filters Name=vpc-id,Values="$vpc" Name=group-name,Values="$VPC_NAME" --query 'SecurityGroups[0].GroupId' --output text)
if [ "$sg" = "None" ]; then
  sg=$(aws ec2 create-security-group --region "$REGION" --vpc-id "$vpc" --group-name "$VPC_NAME" --description "Egress for the catalogue refresh" --query 'GroupId' --output text)
fi

if ! aws ecr describe-repositories --region "$REGION" --repository-names "$NAME" >/dev/null 2>&1; then
  aws ecr create-repository --region "$REGION" --repository-name "$NAME" --image-scanning-configuration scanOnPush=true >/dev/null
fi
cat > "$work/lifecycle.json" <<'EOF'
{"rules":[{"rulePriority":1,"description":"Keep the last five refresh images","selection":{"tagStatus":"any","countType":"imageCountMoreThan","countNumber":5},"action":{"type":"expire"}}]}
EOF
aws ecr put-lifecycle-policy --region "$REGION" --repository-name "$NAME" --lifecycle-policy-text "file://${work}/lifecycle.json" >/dev/null

if ! aws logs describe-log-groups --region "$REGION" --log-group-name-prefix "$LOG_GROUP" --query "logGroups[?logGroupName=='${LOG_GROUP}'].logGroupName" --output text | grep -qx "$LOG_GROUP"; then
  aws logs create-log-group --region "$REGION" --log-group-name "$LOG_GROUP"
fi
aws logs put-retention-policy --region "$REGION" --log-group-name "$LOG_GROUP" --retention-in-days 14

aws ecs create-cluster --region "$REGION" --cluster-name "$CLUSTER" >/dev/null

echo "building the refresh image"
tag=$(date -u +%Y%m%dT%H%M%SZ)
image="${ACCOUNT}.dkr.ecr.${REGION}.amazonaws.com/${NAME}:${tag}"
aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "${ACCOUNT}.dkr.ecr.${REGION}.amazonaws.com"
docker build --platform linux/arm64 -f "${root}/ops/refresh/Dockerfile" -t "$image" "$root"
docker push "$image"

cat > "$work/task.json" <<EOF
{
  "family": "${NAME}",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "256",
  "memory": "1024",
  "runtimePlatform": {"cpuArchitecture": "ARM64", "operatingSystemFamily": "LINUX"},
  "executionRoleArn": "arn:aws:iam::${ACCOUNT}:role/${EXEC_ROLE}",
  "taskRoleArn": "arn:aws:iam::${ACCOUNT}:role/${TASK_ROLE}",
  "containerDefinitions": [
    {
      "name": "refresh",
      "image": "${image}",
      "essential": true,
      "environment": [
        {"name": "AMPLIFY_BACKEND_BRANCH_ARN", "value": "${BRANCH_ARN}"},
        {"name": "AMPLIFY_DATABASE_HOST", "value": "bibliotecas-gasteiz.db.amplify.app"},
        {"name": "AMPLIFY_DATABASE_PORT", "value": "5432"},
        {"name": "AMPLIFY_DATABASE_NAME", "value": "amplify"},
        {"name": "AWS_REGION", "value": "${REGION}"},
        {"name": "AWS_DEFAULT_REGION", "value": "${REGION}"}
      ],
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "${LOG_GROUP}",
          "awslogs-region": "${REGION}",
          "awslogs-stream-prefix": "refresh"
        }
      }
    }
  ]
}
EOF
task_arn=$(aws ecs register-task-definition --region "$REGION" --cli-input-json "file://${work}/task.json" --query 'taskDefinition.taskDefinitionArn' --output text)

network="awsvpcConfiguration={subnets=[${subnet_a},${subnet_b}],securityGroups=[${sg}],assignPublicIp=ENABLED}"

if [ "$SCHEDULE" = 1 ]; then
  cat > "$work/target.json" <<EOF
{
  "RoleArn": "arn:aws:iam::${ACCOUNT}:role/${SCHEDULER_ROLE}",
  "Arn": "arn:aws:ecs:${REGION}:${ACCOUNT}:cluster/${CLUSTER}",
  "EcsParameters": {
    "TaskDefinitionArn": "${task_arn}",
    "TaskCount": 1,
    "LaunchType": "FARGATE",
    "PlatformVersion": "LATEST",
    "NetworkConfiguration": {
      "awsvpcConfiguration": {
        "Subnets": ["${subnet_a}", "${subnet_b}"],
        "SecurityGroups": ["${sg}"],
        "AssignPublicIp": "ENABLED"
      }
    }
  }
}
EOF
  if aws scheduler get-schedule --region "$REGION" --name "$NAME" >/dev/null 2>&1; then
    aws scheduler update-schedule \
      --region "$REGION" \
      --name "$NAME" \
      --schedule-expression "cron(0 8 * * ? *)" \
      --schedule-expression-timezone "UTC" \
      --flexible-time-window Mode=OFF \
      --target "file://${work}/target.json" \
      --description "Download the newest Open Data Euskadi dump and refresh the production catalogue" >/dev/null
  else
    aws scheduler create-schedule \
      --region "$REGION" \
      --name "$NAME" \
      --schedule-expression "cron(0 8 * * ? *)" \
      --schedule-expression-timezone "UTC" \
      --flexible-time-window Mode=OFF \
      --target "file://${work}/target.json" \
      --description "Download the newest Open Data Euskadi dump and refresh the production catalogue" >/dev/null
  fi
  echo "schedule bibliotecas-catalogue-refresh at 08:00 UTC"
fi

echo "task ${task_arn}"
echo "image ${image}"

if [ "$RUN" = 1 ]; then
  aws ecs run-task \
    --region "$REGION" \
    --cluster "$CLUSTER" \
    --task-definition "$task_arn" \
    --launch-type FARGATE \
    --platform-version LATEST \
    --network-configuration "$network" \
    --query 'tasks[0].taskArn' \
    --output text
fi
