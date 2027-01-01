/**
 * Thème visuel : le sélecteur d'ambiance et le thème CSS qui suit.
 * Le thème CSS (couleurs du HUD et du schéma) est posé sur `<html>` via
 * `data-backdrop`, la même ambiance que celle de la scène 3D.
 */
import { BACKDROPS, BACKDROP_LABELS, type BackdropName } from '../game/backdrops';

export interface ThemeUiDeps {
  /** Lecture/écriture du thème persisté. */
  getBackdrop: () => BackdropName | undefined;
  setBackdrop: (name: BackdropName) => void;
  /** Appliqué à la scène 3D quand le joueur change d'ambiance. */
  applySceneBackdrop: (name: BackdropName) => void;
  /** Événement du didacticiel (geste « ambiance »). */
  coachFeed: (e: { kind: 'backdrop' }) => void;
}

let deps: ThemeUiDeps | null = null;

export function initThemeUi(d: ThemeUiDeps): void {
  deps = d;
  const select = document.getElementById('backdrop-select') as HTMLSelectElement;
  for (const name of BACKDROPS) {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = BACKDROP_LABELS[name];
    select.appendChild(opt);
  }
  select.value = deps.getBackdrop() ?? 'atelier';
  applyTheme(select.value as BackdropName);
  select.addEventListener('change', () => {
    deps!.coachFeed({ kind: 'backdrop' });
    const name = select.value as BackdropName;
    deps!.setBackdrop(name);
    deps!.applySceneBackdrop(name);
    applyTheme(name);
  });
}

/** Le thème CSS (couleurs du HUD et du schéma) suit l'ambiance 3D. */
export function applyTheme(name: BackdropName): void {
  document.documentElement.dataset['backdrop'] = name;
}
