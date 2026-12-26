import { notFound } from "next/navigation";

/** Any address no other page answers, so visitors get our own not-found page in their language. */
export default function MissingPage() {
  notFound();
}
