import Image from "next/image";

// The Workari wordmark (vector, crisp at any size). Height comes from
// `className` (e.g. "h-8"); the width follows the logo's 4234×1053 shape.
export default function BrandLogo({
  name,
  className = "h-8",
  priority = false,
}: {
  name: string;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src="/brand/workari-logo.svg"
      alt={name}
      width={4234}
      height={1053}
      unoptimized
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      className={`w-auto ${className}`}
    />
  );
}
