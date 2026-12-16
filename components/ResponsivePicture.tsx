import { getImageProps } from "next/image";

// Only our own files and Cloudinary go through the image optimizer (the same
// sources next.config.ts and the server's imageSchema allow).
export const optimizable = (src: string) =>
  src.startsWith("/") || src.startsWith("https://res.cloudinary.com/");

// A responsive <picture> with an optional separate mobile photo (art
// direction). Every source gets a resized, AVIF/WebP srcSet so phones download
// a phone-sized file instead of the full upload.
export default function ResponsivePicture({
  src,
  mobileSrc,
  alt,
  sizes,
  eager = false,
  className,
  pictureClassName,
}: {
  src: string;
  mobileSrc?: string;
  alt: string;
  sizes: string;
  eager?: boolean;
  className?: string;
  pictureClassName?: string;
}) {
  const loading = eager ? "eager" : "lazy";
  const fetchPriority = eager ? "high" : undefined;
  if (!src) return null;
  if (!optimizable(src))
    return (
      <picture className={pictureClassName}>
        {mobileSrc && <source media="(max-width:640px)" srcSet={mobileSrc} />}
        <img src={src} alt={alt} loading={loading} className={className} />
      </picture>
    );
  const common = { alt, sizes, quality: 75 };
  const {
    props: { srcSet: desktop, ...rest },
  } = getImageProps({ ...common, src, width: 1600, height: 1000 });
  const mobile =
    mobileSrc && optimizable(mobileSrc)
      ? getImageProps({ ...common, src: mobileSrc, width: 800, height: 1200 })
          .props.srcSet
      : mobileSrc;
  return (
    <picture className={pictureClassName}>
      {mobile && <source media="(max-width:640px)" srcSet={mobile} />}
      <img
        {...rest}
        srcSet={desktop}
        loading={loading}
        fetchPriority={fetchPriority}
        className={className}
      />
    </picture>
  );
}
