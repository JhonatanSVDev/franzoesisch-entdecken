/**
 * node scripts/generate-icons.mjs — renders the app icons from assets/icon-source.svg (a cream
 * square with a navy bowl drawing). Run it again after changing the SVG; the PNGs are committed.
 *
 * - icon.png (1024): the SVG as it is.
 * - android-icon-background.png (512): the cream colour only.
 * - android-icon-foreground.png (512): the drawing on transparent; it already sits inside the
 *   adaptive-icon safe circle (66 %), so it is not rescaled.
 * - android-icon-monochrome.png (432): the navy shapes as white, the cream details cut out
 *   (Android 13 themed icons use only the alpha channel).
 * - favicon.png (48).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const assetsFolder = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
const sourceSvg = readFileSync(join(assetsFolder, 'icon-source.svg'), 'utf8').replace(/<metadata>[\s\S]*?<\/metadata>/, '');

export const ICON_BACKGROUND_COLOR = 'rgb(242,236,218)';
const NAVY_COLORS = ['rgb(15,17,91)', 'rgb(15,24,41)'];

const svgOpening = sourceSvg.match(/<svg[^>]*>/)[0];
const pathElements = sourceSvg.match(/<path[^>]*\/>/g);
const isBackgroundSquare = (pathElement) => pathElement.includes(`fill="${ICON_BACKGROUND_COLOR}"`) && pathElement.includes('M 0 0 L 4358 0');
const drawingPaths = pathElements.filter((pathElement) => !isBackgroundSquare(pathElement));

function renderPng(svgText, sizeInPixels, fileName) {
  const pngBytes = new Resvg(svgText, { fitTo: { mode: 'width', value: sizeInPixels } }).render().asPng();
  writeFileSync(join(assetsFolder, fileName), pngBytes);
  console.log(`✓ assets/${fileName} (${sizeInPixels} px)`);
}

const withPaths = (paths) => `${svgOpening}${paths.join('')}</svg>`;

renderPng(withPaths(pathElements), 1024, 'icon.png');
renderPng(withPaths(pathElements.filter(isBackgroundSquare)), 512, 'android-icon-background.png');
renderPng(withPaths(drawingPaths), 512, 'android-icon-foreground.png');
renderPng(withPaths(pathElements), 48, 'favicon.png');

// Monochrome: navy shapes white, every other drawing colour cuts a hole.
const monochromeMask = drawingPaths
  .map((pathElement) => pathElement.replace(/fill="[^"]*"/, NAVY_COLORS.some((navyColor) => pathElement.includes(`fill="${navyColor}"`)) ? 'fill="white"' : 'fill="black"'))
  .join('');
renderPng(
  `${svgOpening}<defs><mask id="shape" maskUnits="userSpaceOnUse" x="0" y="0" width="4358" height="4358">${monochromeMask}</mask></defs><rect width="4358" height="4358" fill="white" mask="url(#shape)"/></svg>`,
  432,
  'android-icon-monochrome.png',
);
