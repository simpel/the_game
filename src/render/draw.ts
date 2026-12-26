// One frame: the map in 3D (scene.ts, on the ground of ground.ts), or drawn flat where the browser has no WebGL.
import { gl } from "./canvas";
import { drawFlat } from "./flat";
import { drawScene } from "./scene";

export const draw = (): void => (gl ? drawScene() : drawFlat());
