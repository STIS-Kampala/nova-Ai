"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n";
import { Picture } from "../ui";

export function Gallery({ images, name }: { images: string[]; name: string }) {
  const t = useT();
  const [shown, setShown] = useState(0);
  return (
    <div>
      <Picture id={images[shown]} size="full" alt={name} className="aspect-square w-full rounded-lg" />
      {images.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto p-1">
          {images.map((id, index) => (
            <li key={id}>
              <button
                onClick={() => setShown(index)}
                aria-pressed={index === shown}
                aria-label={t(`صورة ${index + 1}`, `Photo ${index + 1}`)}
                className={`block rounded-md border-2 ${index === shown ? "border-(--color-brand)" : "border-transparent"}`}
              >
                <Picture id={id} alt="" className="size-16 rounded" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
