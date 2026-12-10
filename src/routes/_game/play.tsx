// The game itself: no screen over it (the pause dialog and game over belong to the game, in game/Stage).
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_game/play')({ component: () => null });
