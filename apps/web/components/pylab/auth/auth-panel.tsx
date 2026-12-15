// The photo beside the forms of area A on a computer: the mark on top, the promise and the photographer's credit at the
// foot. Hidden on a phone. The photo is from Unsplash (free licence), served by the app itself from public/ (a resized
// copy, 1400 px): a visitor's request never reaches a third party before sign-in. The credit below keeps the licence.
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Wordmark } from "@/components/pylab/wordmark";

export const AUTH_PHOTO = "/auth-photo.jpg";

export async function AuthPanel() {
  const t = await getTranslations("Auth.panel");
  return (
    <aside className="relative hidden overflow-hidden bg-neutral-900 lg:block">
      <Image src={AUTH_PHOTO} alt="" fill sizes="50vw" className="object-cover opacity-60" />
      <div aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-black/80 via-black/20 to-black/40" />
      <div className="relative flex h-full flex-col justify-between p-12 text-white">
        <Wordmark className="w-fit text-white" />
        <div className="flex flex-col gap-4">
          <p className="max-w-md text-[40px] leading-[1.1] font-bold tracking-[-0.02em]">{t("headline")}</p>
          <p className="max-w-md text-subheading text-white/80">{t("lead")}</p>
          <p className="pt-6 text-xs text-white/80">
            {t.rich("credit", {
              author: (chunks) => (
                <a
                  href="https://unsplash.com/@clark_fransa"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white underline underline-offset-2"
                >
                  {chunks}
                </a>
              ),
              site: (chunks) => (
                <a
                  href="https://unsplash.com/photos/f77Bh3inUpE"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white underline underline-offset-2"
                >
                  {chunks}
                </a>
              ),
            })}
          </p>
        </div>
      </div>
    </aside>
  );
}
