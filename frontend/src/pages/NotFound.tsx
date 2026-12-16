import { ButtonLink } from "../components/ui/Button";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-mono text-sm text-lens-400">404</p>
      <h1 className="font-display text-4xl">This square is empty</h1>
      <p className="text-fog-300">The page you were looking for does not exist, or you do not have access to it.</p>
      <ButtonLink to="/" variant="primary">
        Back to ChessLens
      </ButtonLink>
    </div>
  );
}
