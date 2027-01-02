import { ShelfPage } from "../../../components/shelf";

export const metadata = {
  title: "Mi biblioteca · Bibliotecas",
  description: "Libros marcados como leídos o prestados en las bibliotecas de Vitoria-Gasteiz.",
};

export default function ReadPage() {
  return <ShelfPage kind="read" />;
}
