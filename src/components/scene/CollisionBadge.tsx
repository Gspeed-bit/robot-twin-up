/**
 * Red chip in the scene's top-left corner while any part of the arm overlaps
 * the floor, the stand or the box. role="alert" makes screen readers announce it.
 */
export default function CollisionBadge({ messages }: { messages: string[] }) {
  return (
    <div
      role="alert"
      className="pointer-events-none flex max-w-md items-start gap-2 rounded-md border border-danger/40 bg-ivory/95 px-3 py-2 text-sm text-danger shadow-sm backdrop-blur"
    >
      <span aria-hidden className="mt-px">⚠</span>
      <div>
        <div className="font-medium">Collision</div>
        <ul className="text-xs">
          {messages.map((m) => (
            <li key={m} className="first-letter:uppercase">
              {m}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
