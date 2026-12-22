import {
  CATEGORY_LABELS,
  normalizeKeywords,
  QUALITY_LABELS,
  RARITY_COLORS,
  RARITY_LABELS,
  slugify,
  tokenizeKeywordText,
} from './export.js';

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawKeywordTags(ctx, keywords, startX, startY, maxWidth, ink) {
  const tagH = 34;
  const padX = 12;
  const gapX = 10;
  const gapY = 10;
  let x = startX;
  let y = startY;

  ctx.save();
  ctx.font = '700 18px "Space Grotesk", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  for (const kw of keywords) {
    const label = kw.toUpperCase();
    const tagW = Math.ceil(ctx.measureText(label).width) + padX * 2;
    if (x > startX && x + tagW > startX + maxWidth) {
      x = startX;
      y += tagH + gapY;
    }

    roundRectPath(ctx, x + 3, y + 3, tagW, tagH, 7);
    ctx.fillStyle = ink;
    ctx.fill();

    roundRectPath(ctx, x, y, tagW, tagH, 7);
    ctx.fillStyle = '#FFC400';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = ink;
    ctx.stroke();

    ctx.fillStyle = ink;
    ctx.fillText(label, x + padX, y + tagH / 2 + 1);

    x += tagW + gapX;
  }

  ctx.restore();
  return y + tagH + 14;
}

function measureRichPart(ctx, part, regularFont, boldFont, pillPadX, pillGap) {
  if (part.isKeyword) {
    ctx.font = boldFont;
    return ctx.measureText(part.text).width + pillPadX * 2 + pillGap * 2;
  }
  ctx.font = regularFont;
  return ctx.measureText(part.text).width;
}

function buildRichLines(ctx, text, maxWidth, regularFont, boldFont, pillPadX, pillGap) {
  const paragraphs = String(text || '').split(/\r?\n/);
  const lines = [];
  ctx.font = regularFont;
  const spaceW = ctx.measureText(' ').width;

  for (const paragraph of paragraphs) {
    const tokens = tokenizeKeywordText(paragraph);
    const clusters = [];
    let currentCluster = [];

    for (const token of tokens) {
      if (token.isKeyword) {
        currentCluster.push({ text: token.text, isKeyword: true });
      } else {
        const chunks = token.text.split(/(\s+)/);
        for (const chunk of chunks) {
          if (!chunk) continue;
          if (/^\s+$/.test(chunk)) {
            if (currentCluster.length > 0) {
              clusters.push(currentCluster);
              currentCluster = [];
            }
          } else {
            currentCluster.push({ text: chunk, isKeyword: false });
          }
        }
      }
    }
    if (currentCluster.length > 0) {
      clusters.push(currentCluster);
    }

    if (clusters.length === 0) {
      continue;
    }

    let line = [];
    let lineW = 0;

    for (const cluster of clusters) {
      const clusterW = cluster.reduce(
        (sum, part) => sum + measureRichPart(ctx, part, regularFont, boldFont, pillPadX, pillGap),
        0
      );
      const nextW = line.length > 0 ? lineW + spaceW + clusterW : clusterW;
      if (line.length > 0 && nextW > maxWidth) {
        lines.push(line);
        line = [cluster];
        lineW = clusterW;
      } else {
        line.push(cluster);
        lineW = nextW;
      }
    }
    if (line.length > 0) {
      lines.push(line);
    }
  }

  return lines;
}

function drawRichLine(ctx, line, startX, y, regularFont, boldFont, pillPadX, pillGap, pillH, ink) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = regularFont;
  const spaceW = ctx.measureText(' ').width;
  const centerY = y + pillH / 2 + 0.5;
  let x = startX;

  line.forEach((cluster, clusterIdx) => {
    if (clusterIdx > 0) {
      x += spaceW;
    }
    for (const part of cluster) {
      if (part.isKeyword) {
        ctx.font = boldFont;
        const textW = ctx.measureText(part.text).width;
        const boxX = x + pillGap;
        const boxW = textW + pillPadX * 2;

        roundRectPath(ctx, boxX, y, boxW, pillH, 6);
        ctx.fillStyle = '#FFC400';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = ink;
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.fillText(part.text, boxX + pillPadX, centerY);
        x += boxW + pillGap * 2;
      } else {
        ctx.font = regularFont;
        ctx.fillStyle = ink;
        ctx.fillText(part.text, x, centerY);
        x += ctx.measureText(part.text).width;
      }
    }
  });

  ctx.restore();
}

function drawGeometricArt(ctx, category, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = '#D6E9FF';
  ctx.fillRect(x, y, w, h);

  // Blocos geométricos chapados
  ctx.fillStyle = '#C5DFFF';
  ctx.fillRect(x, y + h * 0.62, w, h * 0.38);

  const cx = x + w / 2;
  const cy = y + h / 2;

  ctx.strokeStyle = '#0F1E36';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'miter';

  if (category === 'Criatura') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 88);
    ctx.lineTo(cx + 92, cy - 18);
    ctx.lineTo(cx + 62, cy + 88);
    ctx.lineTo(cx - 62, cy + 88);
    ctx.lineTo(cx - 92, cy - 18);
    ctx.closePath();
    ctx.fillStyle = '#4A9BF5';
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0F1E36';
    ctx.fillRect(cx - 38, cy - 14, 22, 22);
    ctx.fillRect(cx + 16, cy - 14, 22, 22);
    ctx.fillRect(cx - 34, cy + 36, 68, 10);
  } else if (category === 'Arma') {
    ctx.beginPath();
    ctx.moveTo(cx + 80, cy - 80);
    ctx.lineTo(cx - 56, cy + 56);
    ctx.lineTo(cx - 84, cy + 84);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - 10, cy - 10);
    ctx.lineTo(cx + 42, cy + 42);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + 84, cy - 84);
    ctx.lineTo(cx + 18, cy - 84);
    ctx.lineTo(cx + 84, cy - 18);
    ctx.closePath();
    ctx.fillStyle = '#FFC400';
    ctx.fill();
    ctx.stroke();
  } else if (category === 'Utilitario') {
    // Losango arcano
    ctx.beginPath();
    ctx.moveTo(cx, cy - 90);
    ctx.lineTo(cx + 76, cy);
    ctx.lineTo(cx, cy + 90);
    ctx.lineTo(cx - 76, cy);
    ctx.closePath();
    ctx.fillStyle = '#3178C6';
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, cy - 42);
    ctx.lineTo(cx + 36, cy);
    ctx.lineTo(cx, cy + 42);
    ctx.lineTo(cx - 36, cy);
    ctx.closePath();
    ctx.fillStyle = '#FFC400';
    ctx.fill();
    ctx.stroke();
  } else if (category === 'Terreno') {
    ctx.beginPath();
    ctx.moveTo(x + 60, y + h - 35);
    ctx.lineTo(x + 210, y + 60);
    ctx.lineTo(x + 335, y + 195);
    ctx.lineTo(x + 430, y + 105);
    ctx.lineTo(x + w - 60, y + h - 35);
    ctx.closePath();
    ctx.fillStyle = '#00C885';
    ctx.fill();
    ctx.stroke();
  } else {
    // Item / Comandante
    ctx.beginPath();
    ctx.moveTo(cx - 32, cy - 82);
    ctx.lineTo(cx + 32, cy - 82);
    ctx.lineTo(cx + 24, cy - 16);
    ctx.lineTo(cx + 78, cy + 84);
    ctx.lineTo(cx - 78, cy + 84);
    ctx.lineTo(cx - 24, cy - 16);
    ctx.closePath();
    ctx.fillStyle = '#00C885';
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Renderiza a carta em Canvas 2D (750x1050) e baixa como PNG chapado de alta nitidez.
 */
export async function downloadCardPng(card) {
  const W = 750;
  const H = 1050;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const ink = '#0F1E36';
  const rarityColor = RARITY_COLORS[card.rarity] || '#64748B';
  const darkRarityText = card.rarity === 'Lendaria' || card.rarity === 'Incomum';

  // Fundo externo transparente ou suave
  ctx.clearRect(0, 0, W, H);

  const cardX = 24;
  const cardY = 24;
  const cardW = W - 64;
  const cardH = H - 64;

  // Sombra dura deslocada
  roundRectPath(ctx, cardX + 16, cardY + 16, cardW, cardH, 24);
  ctx.fillStyle = ink;
  ctx.fill();

  // Corpo principal da carta
  ctx.save();
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();

  // Faixa de raridade no topo
  ctx.fillStyle = rarityColor;
  ctx.fillRect(cardX, cardY, cardW, 22);
  ctx.fillStyle = ink;
  ctx.fillRect(cardX, cardY + 22, cardW, 5);

  // Custo de Mana
  const topY = cardY + 46;
  roundRectPath(ctx, cardX + 28, topY, 84, 84, 14);
  ctx.fillStyle = '#3178C6';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = ink;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 48px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(card.manaCost ?? 0), cardX + 70, topY + 44);

  // Badge de raridade
  const rarText = (RARITY_LABELS[card.rarity] || card.rarity).toUpperCase();
  ctx.font = '700 20px "Space Grotesk", sans-serif';
  const rarW = Math.max(115, ctx.measureText(rarText).width + 32);
  roundRectPath(ctx, cardX + cardW - 28 - rarW, topY + 18, rarW, 44, 10);
  ctx.fillStyle = rarityColor;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = ink;
  ctx.stroke();

  ctx.fillStyle = darkRarityText ? ink : '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(rarText, cardX + cardW - 28 - rarW / 2, topY + 41);

  // Nome e categoria
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = ink;
  ctx.font = '700 34px "Space Grotesk", sans-serif';
  const titleMaxW = cardW - 156 - rarW - 20;
  const titleLines = wrapText(ctx, card.name || 'Carta Sem Nome', Math.max(160, titleMaxW)).slice(0, 2);
  titleLines.forEach((line, i) => {
    ctx.fillText(line, cardX + 132, topY + 4 + i * 36);
  });

  ctx.fillStyle = '#355075';
  ctx.font = '700 18px "Space Grotesk", sans-serif';
  ctx.fillText(
    (CATEGORY_LABELS[card.category] || card.category).toUpperCase(),
    cardX + 132,
    topY + (titleLines.length > 1 ? 76 : 48)
  );

  // Janela de arte
  const artX = cardX + 28;
  const artY = topY + 110;
  const artW = cardW - 56;
  const artH = 340;

  ctx.save();
  roundRectPath(ctx, artX, artY, artW, artH, 14);
  ctx.clip();

  const imgSrc = card.imageData || card.imageUrl;
  let drewImage = false;
  if (imgSrc) {
    try {
      const img = await loadImage(imgSrc);
      const zoom = (Number(card.imageZoom ?? 100) || 100) / 100;
      const posY = (Number(card.imagePosY ?? 50) || 50) / 100;
      const scale = Math.max(artW / img.width, artH / img.height) * zoom;
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const drawX = artX + (artW - drawW) / 2;
      const drawY = artY + (artH - drawH) * posY;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      drewImage = true;
    } catch {
      drewImage = false;
    }
  }
  if (!drewImage) {
    drawGeometricArt(ctx, card.category, artX, artY, artW, artH);
  }
  ctx.restore();

  roundRectPath(ctx, artX, artY, artW, artH, 14);
  ctx.lineWidth = 5;
  ctx.strokeStyle = ink;
  ctx.stroke();

  // Tag VEL se tiver velocidade
  if (card.category === 'Criatura' && card.hasVelocidade) {
    roundRectPath(ctx, artX + artW - 86, artY + 14, 72, 34, 8);
    ctx.fillStyle = '#FFC400';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.font = '700 20px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VEL', artX + artW - 50, artY + 32);
  }

  // Faixa Tribos + Coleção
  const stripY = artY + artH + 18;
  roundRectPath(ctx, artX, stripY, artW, 44, 8);
  ctx.fillStyle = ink;
  ctx.fill();

  const tribesText = card.tribes?.length ? card.tribes.join(' / ').toUpperCase() : 'SEM TRIBO';
  const collText = (card.collection || 'BASE SET').toUpperCase();
  ctx.font = '700 18px "Space Grotesk", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(tribesText, artX + 16, stripY + 23);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFC400';
  ctx.fillText(collText, artX + artW - 16, stripY + 23);

  // Metadados (Qualidade + Código) — calculamos antes para limitar altura da descrição
  const metaY = cardY + cardH - 132;
  let flavorLines = [];
  let flavorTopY = metaY - 12;
  if (card.flavorText) {
    ctx.font = 'italic 500 19px "Space Grotesk", sans-serif';
    flavorLines = wrapText(ctx, `"${card.flavorText}"`, artW).slice(0, 2);
    flavorTopY = cardY + cardH - 160 - flavorLines.length * 24;
  }

  // Corpo: palavras-chave + habilidade + descrição (com palavras-chave destacadas) + flavor
  let cursorY = stripY + 60;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const activeKeywords = normalizeKeywords(card.keywords);
  if (activeKeywords.length > 0) {
    cursorY = drawKeywordTags(ctx, activeKeywords, artX, cursorY, artW, ink);
  }

  if (card.abilityName || card.abilityTrigger) {
    const abTitle = [card.abilityTrigger, card.abilityName].filter(Boolean).join(' — ').toUpperCase();
    ctx.fillStyle = '#F0F7FF';
    ctx.fillRect(artX, cursorY - 6, artW, 42);
    ctx.fillStyle = '#3178C6';
    ctx.fillRect(artX, cursorY - 6, 8, 42);
    ctx.font = '700 20px "Space Grotesk", sans-serif';
    ctx.fillText(abTitle, artX + 20, cursorY + 4);
    cursorY += 50;
  }

  const descTrimmed = (card.description || '').trim();
  const descText =
    descTrimmed ||
    (card.abilityName || card.abilityTrigger
      ? 'Descreva o efeito da habilidade.'
      : activeKeywords.length > 0
        ? ''
        : 'Sem descrição adicionada.');

  if (descText) {
    const regularFont = '600 23px "Space Grotesk", sans-serif';
    const boldFont = '700 23px "Space Grotesk", sans-serif';
    const pillPadX = 8;
    const pillGap = 2;
    const pillH = 30;
    const lineStep = 38;
    const richLines = buildRichLines(ctx, descText, artW, regularFont, boldFont, pillPadX, pillGap);
    const maxBottomY = flavorTopY - 10;

    for (const line of richLines) {
      if (cursorY + pillH > maxBottomY) break;
      drawRichLine(ctx, line, artX, cursorY, regularFont, boldFont, pillPadX, pillGap, pillH, ink);
      cursorY += lineStep;
    }
  }

  if (flavorLines.length > 0) {
    ctx.fillStyle = '#355075';
    ctx.font = 'italic 500 19px "Space Grotesk", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    let flavorY = flavorTopY;
    flavorLines.forEach((line) => {
      ctx.fillText(line, artX, flavorY);
      flavorY += 24;
    });
  }

  ctx.fillStyle = '#355075';
  ctx.font = '700 17px "Space Grotesk", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`QUALIDADE: ${(QUALITY_LABELS[card.quality] || card.quality).toUpperCase()}`, artX, metaY);
  ctx.textAlign = 'right';
  ctx.fillText((card.setCode || 'CUSTOM-001').toUpperCase(), artX + artW, metaY);

  // Rodapé ATK / DEF ou Efeito
  const footH = 92;
  const footY = cardY + cardH - footH;
  ctx.fillStyle = ink;
  ctx.fillRect(cardX, footY - 5, cardW, 5);

  if (card.category === 'Criatura' || card.category === 'Arma') {
    const halfW = cardW / 2;
    const prefix = card.category === 'Arma' ? '+' : '';
    ctx.fillStyle = '#FF4D4D';
    ctx.fillRect(cardX, footY, halfW, footH);
    ctx.fillStyle = '#00C885';
    ctx.fillRect(cardX + halfW, footY, halfW, footH);
    ctx.fillStyle = ink;
    ctx.fillRect(cardX + halfW - 3, footY, 6, footH);

    ctx.font = '700 44px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`ATK ${prefix}${card.attack ?? 0}`, cardX + halfW / 2, footY + footH / 2 + 2);
    ctx.fillStyle = ink;
    ctx.fillText(`DEF ${prefix}${card.defense ?? 0}`, cardX + halfW + halfW / 2, footY + footH / 2 + 2);
  } else if (card.category === 'Comandante') {
    ctx.fillStyle = '#00C885';
    ctx.fillRect(cardX, footY, cardW, footH);
    ctx.fillStyle = ink;
    ctx.font = '700 42px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`VIDA BASE ${card.defense ?? 1000}`, cardX + cardW / 2, footY + footH / 2 + 2);
  } else {
    ctx.fillStyle = '#FFC400';
    ctx.fillRect(cardX, footY, cardW, footH);
    ctx.fillStyle = ink;
    ctx.font = '700 32px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label =
      card.category === 'Terreno'
        ? `TERRENO: ${(card.effectId || 'GLOBAL').toUpperCase()}`
        : `${card.category === 'Utilitario' ? 'MAGIA' : 'ITEM'}: ${(card.effectId || 'EFEITO').toUpperCase()}`;
    ctx.fillText(label, cardX + cardW / 2, footY + footH / 2 + 2);
  }

  ctx.restore();

  // Borda externa nítida
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.lineWidth = 6;
  ctx.strokeStyle = ink;
  ctx.stroke();

  const link = document.createElement('a');
  link.download = `${slugify(card.name || 'carta')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
