// A first segment that is no locale (a path with a dot, an unknown /api route, which the proxy leaves alone): the root
// layout only passes its children through, so this draws its own document. Every other unknown path reaches
// [locale]/[...rest] and gets the localized not-found page.
import en from "@/messages/en.json";

export default function RootNotFound() {
  return (
    <html lang="en">
      <body>
        <main>
          <h1>{en.NotFound.title}</h1>
          <a href="/en">{en.NotFound.back}</a>
        </main>
      </body>
    </html>
  );
}
