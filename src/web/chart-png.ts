/**
 * Turns the chart's SVG panels into one PNG. The panels are styled by CSS
 * variables, which a standalone SVG cannot see, so the computed styles are
 * copied onto a clone before it is drawn to a canvas.
 */

const STYLE_PROPS = [
  'fill',
  'stroke',
  'stroke-width',
  'stroke-dasharray',
  'font-family',
  'font-size',
  'font-weight',
] as const;

const SCALE = 2;
const PADDING = 16;

function inlineStyles(source: Element, target: Element): void {
  const computed = getComputedStyle(source);
  const style = STYLE_PROPS.map(
    (p) => `${p}:${computed.getPropertyValue(p)}`,
  ).join(';');
  target.setAttribute('style', style);
  Array.from(source.children).forEach((child, i) => {
    const twin = target.children[i];
    if (twin) inlineStyles(child, twin);
  });
}

function svgToImage(svg: SVGSVGElement): Promise<HTMLImageElement> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  inlineStyles(svg, clone);
  clone.querySelectorAll('.hover-target, .hover-rule').forEach((el) => {
    el.remove();
  });
  const text = new XMLSerializer().serializeToString(clone);
  const image = new Image();
  return new Promise((resolve, reject) => {
    image.onload = () => {
      resolve(image);
    };
    image.onerror = () => {
      reject(new Error('Could not draw the chart.'));
    };
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  });
}

/** Draws every panel in the container side by side on the page background. */
export async function chartToPng(
  container: HTMLElement,
  background: string,
): Promise<Blob> {
  const svgs = Array.from(
    container.querySelectorAll<SVGSVGElement>('svg.panel'),
  );
  const images = await Promise.all(svgs.map(svgToImage));
  const width = images.reduce((sum, img) => sum + img.width + PADDING, PADDING);
  const height = Math.max(...images.map((img) => img.height)) + PADDING * 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * SCALE;
  canvas.height = height * SCALE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is not available.');
  context.scale(SCALE, SCALE);
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);
  let x = PADDING;
  for (const image of images) {
    context.drawImage(image, x, PADDING);
    x += image.width + PADDING;
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not make the PNG.'));
    }, 'image/png');
  });
}
