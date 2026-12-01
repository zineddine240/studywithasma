"use client";

import { useState } from "react";
import { PlayCircle } from "lucide-react";

interface LessonThumbnailProps {
  src?: string | null;
  alt: string;
  iconSizeClassName?: string;
}

export function LessonThumbnail({
  src,
  alt,
  iconSizeClassName = "w-12 h-12",
}: LessonThumbnailProps) {
  const [failed, setFailed] = useState(false);

  return (
    <>
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="origin"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : null}
      <div className="absolute inset-0 flex items-center justify-center bg-black/15 group-hover:bg-black/30 transition-colors">
        <PlayCircle
          className={`${iconSizeClassName} text-white opacity-90 drop-shadow-md group-hover:scale-110 transition-transform`}
        />
      </div>
    </>
  );
}
