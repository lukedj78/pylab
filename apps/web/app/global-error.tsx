"use client";
import en from "@/messages/en.json";

/**
 * The last net: an error in the root or locale layout itself, where no translation or theme is available. Draws its
 * own document, in English, and offers the one thing left to do.
 */
export default function GlobalError() {
  const t = en.System.error;
  return (
    <html lang="en">
      <body>
        <main>
          <h1>{t.title}</h1>
          <p>{t.body}</p>
          <a href="/en">{t.retry}</a>
        </main>
      </body>
    </html>
  );
}
