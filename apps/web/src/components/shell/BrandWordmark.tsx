export function BrandWordmark({
  as: Tag = "span",
  className = "",
}: {
  as?: "span" | "h1";
  className?: string;
}) {
  return (
    <Tag className={`brand-wordmark ${className}`.trim()}>
      <span className="brand-giwa">GIWA</span>
      <span className="brand-launch"> Launchpad</span>
    </Tag>
  );
}
