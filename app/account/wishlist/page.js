import { ShelfPage } from "../../../components/shelf";

export const metadata = {
  title: "Mi biblioteca · Bibliotecas",
  description: "Libros marcados para pedir prestados en las bibliotecas de Vitoria-Gasteiz.",
};

export default function WishlistPage() {
  return <ShelfPage kind="wishlist" />;
}
