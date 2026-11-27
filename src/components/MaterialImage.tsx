import { useState } from 'react';
import { BookOpen, Cpu, FlaskConical, Wrench, Package } from 'lucide-react';
import { HERO_IMAGE_SRC, IMAGE_PRESETS, ImageKey, MaterialCategory } from '../types';

interface MaterialImageProps {
  imageKey: ImageKey | 'hero-banner';
  category?: MaterialCategory;
  alt: string;
  className?: string;
}

function CategoryFallbackIcon({ category }: { category?: MaterialCategory }) {
  switch (category) {
    case 'Electronics & Kits':
      return <Cpu className="w-8 h-8 text-zinc-400" />;
    case 'Lab Coats & Safety':
      return <FlaskConical className="w-8 h-8 text-zinc-400" />;
    case 'Books & Notes':
      return <BookOpen className="w-8 h-8 text-zinc-400" />;
    case 'Drafting & Tools':
      return <Wrench className="w-8 h-8 text-zinc-400" />;
    default:
      return <Package className="w-8 h-8 text-zinc-400" />;
  }
}

export function MaterialImage({ imageKey, category, alt, className = '' }: MaterialImageProps) {
  const [failed, setFailed] = useState(false);

  const src =
    imageKey === 'hero-banner'
      ? HERO_IMAGE_SRC
      : IMAGE_PRESETS[imageKey]?.src || IMAGE_PRESETS.hero.src;

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-zinc-100 to-zinc-200/70 text-zinc-500 p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <CategoryFallbackIcon category={category} />
        <span className="mt-2 text-xs font-medium text-zinc-600 line-clamp-2 max-w-[180px]">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
