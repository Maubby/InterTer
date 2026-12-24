// Les cadres de la carte des terters : la métropole (public/carte/france.svg) et
// les cinq territoires d'outre-mer, qui ont chacun leur propre carte. Contours
// simplifiés tracés à la main en [longitude, latitude], arrondis au dessin.
import { PROJECTION, versCarte } from "./projection";

export const METROPOLE = "Métropole";
// Tous les cadres ont le format de la carte de France
export const LARGEUR = PROJECTION.LARGEUR;
export const HAUTEUR = PROJECTION.HAUTEUR;

type Contour = [number, number][];

const CONTOURS: Record<string, Contour[]> = {
  Guadeloupe: [
    // Basse-Terre
    [[-61.55, 16.29], [-61.6, 16.28], [-61.65, 16.31], [-61.71, 16.34], [-61.76, 16.36], [-61.81, 16.32], [-61.8, 16.23], [-61.78, 16.14], [-61.77, 16.06], [-61.75, 15.99], [-61.71, 15.94], [-61.64, 15.96], [-61.57, 16.03], [-61.56, 16.12], [-61.58, 16.18], [-61.54, 16.22]],
    // Grande-Terre
    [[-61.55, 16.29], [-61.55, 16.23], [-61.48, 16.2], [-61.38, 16.22], [-61.27, 16.24], [-61.17, 16.25], [-61.25, 16.29], [-61.33, 16.34], [-61.38, 16.4], [-61.42, 16.47], [-61.46, 16.52], [-61.51, 16.48], [-61.53, 16.41], [-61.5, 16.36]],
    // Marie-Galante
    [[-61.33, 15.92], [-61.3, 15.87], [-61.23, 15.86], [-61.19, 15.91], [-61.2, 15.97], [-61.25, 16.02], [-61.31, 15.98]],
    // La Désirade
    [[-61.1, 16.3], [-61.05, 16.3], [-60.99, 16.33], [-61.03, 16.34], [-61.09, 16.32]],
    // Les Saintes
    [[-61.61, 15.86], [-61.59, 15.84], [-61.56, 15.86], [-61.58, 15.89]],
    [[-61.66, 15.85], [-61.64, 15.83], [-61.62, 15.85], [-61.64, 15.87]],
  ],
  Martinique: [
    [[-61.23, 14.82], [-61.21, 14.87], [-61.15, 14.89], [-61.1, 14.87], [-61.05, 14.82], [-61, 14.79], [-60.95, 14.75], [-60.88, 14.78], [-60.9, 14.73], [-60.94, 14.72], [-60.91, 14.68], [-60.87, 14.62], [-60.84, 14.56], [-60.81, 14.49], [-60.81, 14.42], [-60.87, 14.38], [-60.88, 14.44], [-60.94, 14.46], [-61.02, 14.46], [-61.09, 14.46], [-61.1, 14.52], [-61.05, 14.56], [-61.01, 14.56], [-61.02, 14.6], [-61.08, 14.59], [-61.14, 14.64], [-61.18, 14.69], [-61.19, 14.75]],
  ],
  Guyane: [
    [[-54.02, 5.75], [-53.85, 5.76], [-53.5, 5.58], [-53.1, 5.5], [-52.75, 5.27], [-52.45, 5.02], [-52.25, 4.92], [-52, 4.65], [-51.88, 4.45], [-51.68, 4.18], [-51.68, 3.98], [-51.95, 3.72], [-52.2, 3.3], [-52.45, 2.85], [-52.65, 2.42], [-52.95, 2.18], [-53.35, 2.28], [-53.8, 2.32], [-54.15, 2.13], [-54.55, 2.32], [-54.25, 2.75], [-54.05, 3.25], [-54.02, 3.6], [-54.3, 4], [-54.45, 4.4], [-54.46, 4.9], [-54.2, 5.3]],
  ],
  "La Réunion": [
    [[55.45, -20.87], [55.54, -20.89], [55.63, -20.91], [55.69, -20.97], [55.72, -21.04], [55.78, -21.1], [55.81, -21.17], [55.84, -21.23], [55.82, -21.31], [55.77, -21.37], [55.68, -21.39], [55.58, -21.38], [55.48, -21.35], [55.4, -21.3], [55.32, -21.27], [55.28, -21.2], [55.27, -21.14], [55.21, -21.06], [55.23, -21.01], [55.27, -20.99], [55.27, -20.93], [55.34, -20.91], [55.4, -20.88]],
  ],
  Mayotte: [
    [[45.07, -12.65], [45.05, -12.69], [45.04, -12.74], [45.08, -12.78], [45.09, -12.83], [45.09, -12.87], [45.06, -12.91], [45.08, -12.96], [45.11, -13], [45.15, -12.98], [45.2, -12.97], [45.21, -12.92], [45.2, -12.87], [45.23, -12.83], [45.24, -12.77], [45.21, -12.73], [45.15, -12.7], [45.11, -12.67]],
    [[45.26, -12.77], [45.29, -12.76], [45.3, -12.8], [45.28, -12.82], [45.26, -12.8]],
  ],
};

export const OUTRE_MER = Object.keys(CONTOURS);

// Marges autour de l'île : à gauche, la place des boutons de zoom
const [GAUCHE, AUTOUR] = [130, 42];

const MILIEU = (GAUCHE + LARGEUR - AUTOUR) / 2 / LARGEUR;

const CADRES = Object.fromEntries(
  Object.entries(CONTOURS).map(([nom, contours]) => {
    const points = contours.flat();
    const lons = points.map((p) => p[0]);
    const lats = points.map((p) => p[1]);
    const [ouest, est] = [Math.min(...lons), Math.max(...lons)];
    const [sud, nord] = [Math.min(...lats), Math.max(...lats)];
    const lat0 = (sud + nord) / 2;
    const lon0 = (ouest + est) / 2;
    const cos = Math.cos((lat0 * Math.PI) / 180);
    const echelle = Math.min(
      (LARGEUR - GAUCHE - AUTOUR) / ((est - ouest) * cos),
      (HAUTEUR - 2 * AUTOUR) / (nord - sud)
    );
    return [nom, { lat0, lon0, cos, echelle }];
  })
);

// Position d'une commune : son cadre, et sa place dedans (fractions 0..1).
// null si la commune n'a pas de coordonnées ou sort de tous les cadres.
export function placer(region: string, lat: number | null, lon: number | null) {
  if (lat == null || lon == null) return null;
  const ile = CADRES[region];
  const lieu = ile ? region : METROPOLE;
  const { fx, fy } = ile
    ? {
        fx: MILIEU + ((lon - ile.lon0) * ile.cos * ile.echelle) / LARGEUR,
        fy: 0.5 - ((lat - ile.lat0) * ile.echelle) / HAUTEUR,
      }
    : versCarte(lat, lon);
  if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
  return { lieu, fx, fy };
}

// Tracé d'un territoire d'outre-mer : les angles sont arrondis en prenant le
// milieu de chaque côté comme point de passage.
export const TRACES: Record<string, string> = Object.fromEntries(
  Object.entries(CONTOURS).map(([nom, contours]) => [
    nom,
    contours
      .map((contour) => {
        const p = contour.map(([lon, lat]) => {
          const { fx, fy } = placer(nom, lat, lon)!;
          return [fx * LARGEUR, fy * HAUTEUR];
        });
        const milieu = (i: number) => {
          const [a, b] = [p[i % p.length], p[(i + 1) % p.length]];
          return `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`;
        };
        return (
          `M${milieu(p.length - 1)}` +
          p.map((q, i) => `Q${q[0].toFixed(1)} ${q[1].toFixed(1)} ${milieu(i)}`).join("") +
          "Z"
        );
      })
      .join(""),
  ])
);
