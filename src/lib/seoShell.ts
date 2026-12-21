/** Снимает статические SEO-теги оболочки до работы Helmet, иначе React 19 оставит дубли. */
export function releaseSeoShell(doc: Document = document) {
  doc.querySelectorAll('[data-seo-shell]').forEach((node) => node.remove())
}
