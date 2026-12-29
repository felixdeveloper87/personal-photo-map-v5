import logoUrl from '../../../../assets/logo.png';
import { color, font } from '../../../../design/tokens';

// Build once at high resolution so the preview and the export share the same mark.
let brand;
export function loadVideoBrand() {
  if (!brand) {
    brand = renderBrand().catch(error => {
      brand = null;
      throw error;
    });
  }
  return brand;
}

async function renderBrand() {
  const logo = new Image();
  logo.src = logoUrl;
  await logo.decode();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const regular = '96px ' + font.display;
  const italic = 'italic ' + regular;
  ctx.font = regular;
  const photoWidth = ctx.measureText('Photo').width;
  ctx.font = italic;
  const mapWidth = ctx.measureText('Map').width;
  const textX = 166;
  canvas.width = Math.ceil(textX + photoWidth + mapWidth + 40);
  canvas.height = 156;
  ctx.fillStyle = 'rgba(8, 10, 15, 0.62)';
  ctx.beginPath();
  ctx.roundRect(0, 0, canvas.width, canvas.height, 40);
  ctx.fill();
  ctx.drawImage(logo, 24, 16, 124, 124);
  ctx.font = regular;
  ctx.fillStyle = color.text;
  ctx.fillText('Photo', textX, 106);
  ctx.font = italic;
  ctx.fillStyle = color.primary;
  ctx.fillText('Map', textX + photoWidth, 106);
  return canvas;
}
