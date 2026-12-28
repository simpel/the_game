// The game itself: no screen over it (the pause dialog and game over belong to the game, in game/Stage).
import { createFileRoute } from '@tanstack/react-router';
import { PRIVATE } from '../../app/seo';

export const Route = createFileRoute('/_game/play')({ head: () => PRIVATE('Playing · Road'), component: () => null });
