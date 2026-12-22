import {
  buildTemplateId,
  CATEGORY_LABELS,
  generateUuid,
  getBackendCardTypeVariant,
  normalizeImportedCard,
  normalizeKeywords,
  QUALITY_LABELS,
  RARITY_COLORS,
  RARITY_LABELS,
  slugify,
  toBackendCard,
  toBatchRustModule,
  toBuilderExport,
  tokenizeKeywordText,
  toRustSnippet,
} from './export.js';
import { downloadCardPng } from './cardCanvas.js';

const STORAGE_KEY = 'infinity_card_builder_library_v1';

const PRESETS = {
  criatura: {
    name: 'Fusca Turbo',
    category: 'Criatura',
    manaCost: 3,
    rarity: 'Rara',
    quality: 'Excelente',
    collection: 'Carros Turbo',
    setCode: 'CAR-001',
    tribes: ['Carros', 'Cibernético'],
    keywords: ['Rapidez'],
    attack: 240,
    defense: 310,
    hasVelocidade: true,
    abilityName: 'Arrancada Relâmpago',
    abilityTrigger: 'Ao Entrar',
    effectId: 'velocidade_entrada',
    description: 'Ignora enjoo de invocação e pode atacar no mesmo turno em que entra no campo. Ao vencer um combate, ativa Investida.',
    flavorText: 'Ninguém na pista noturna ouve o motor antes da linha de chegada.',
    imageData: '',
    imageUrl: '',
    imagePosY: 50,
    imageZoom: 100,
  },
  arma: {
    name: 'Nitro V12',
    category: 'Arma',
    manaCost: 2,
    rarity: 'Epica',
    quality: 'MuitoBoa',
    collection: 'Carros Turbo',
    setCode: 'CAR-014',
    tribes: ['Carros', 'Relíquia'],
    keywords: ['Investida'],
    attack: 140,
    defense: 60,
    hasVelocidade: false,
    abilityName: 'Sobrecarga de Motor',
    abilityTrigger: 'Passiva',
    effectId: 'equip_nitro',
    description: 'Equipe em uma criatura sua (máx. 2 armas). Concede +140 ATK, +60 DEF e Investida enquanto equipada.',
    flavorText: 'Um toque no botão vermelho transforma aço em cometa.',
    imageData: '',
    imageUrl: '',
    imagePosY: 50,
    imageZoom: 100,
  },
  utilitario: {
    name: 'Raio Arcano',
    category: 'Utilitario',
    manaCost: 2,
    rarity: 'Incomum',
    quality: 'Boa',
    collection: 'Base Set',
    setCode: 'BASE-042',
    tribes: ['Magia', 'Elemental'],
    keywords: [],
    attack: 0,
    defense: 0,
    hasVelocidade: false,
    abilityName: 'Descarga Direta',
    abilityTrigger: 'Instantânea',
    effectId: 'damage_150',
    description: 'Causa 150 de dano direto ao oponente ativo com Drenar e vai imediatamente para o cemitério.',
    flavorText: 'Energia pura concentrada em um único estalo.',
    imageData: '',
    imageUrl: '',
    imagePosY: 50,
    imageZoom: 100,
  },
  terreno: {
    name: 'Pântano Tóxico',
    category: 'Terreno',
    manaCost: 3,
    rarity: 'Lendaria',
    quality: 'Perfeita',
    collection: 'Brejo Sombrio',
    setCode: 'SAP-009',
    tribes: ['Sapos', 'Pântano'],
    keywords: [],
    attack: 0,
    defense: 0,
    hasVelocidade: false,
    abilityName: 'Domínio do Brejo',
    abilityTrigger: 'Global',
    effectId: 'pantano_toxico',
    description: 'Sobrescreve qualquer terreno ativo no campo. Criaturas da tribo Sapos recebem Furtivo e Death Touch no ambiente.',
    flavorText: 'Onde o solo borbulha, os anfíbios reinam.',
    imageData: '',
    imageUrl: '',
    imagePosY: 50,
    imageZoom: 100,
  },
};

function createCardFromPreset(presetKey = 'criatura') {
  const base = PRESETS[presetKey] || PRESETS.criatura;
  const card = {
    id: generateUuid(),
    ...structuredClone(base),
    templateId: '',
  };
  card.templateId = buildTemplateId(card);
  return card;
}

// Estado da aplicação
let currentCard = createCardFromPreset('criatura');
let autoTemplateId = true;
let activeExportTab = 'backend-json';
let library = loadLibrary();

function loadLibrary() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => {
      if (!item || typeof item !== 'object') return item;
      const clean = { ...item, keywords: normalizeKeywords(item.keywords) };
      delete clean.mutations;
      return clean;
    });
  } catch {
    return [];
  }
}

function persistLibrary() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(library));
  } catch {
    showNotice('Armazenamento local cheio. Exporte sua coleção em JSON para não perder imagens grandes.', 'error');
  }
}

// Referências DOM
const el = {
  notice: document.getElementById('notice'),
  noticeText: document.getElementById('notice-text'),
  noticeClose: document.getElementById('notice-close'),

  categoryButtons: document.querySelectorAll('#category-buttons .segment-btn'),
  rarityButtons: document.querySelectorAll('#rarity-buttons .rarity-btn'),
  presetButtons: document.querySelectorAll('[data-preset]'),
  exportTabs: document.querySelectorAll('#export-tabs .export-tab'),

  name: document.getElementById('input-name'),
  templateId: document.getElementById('input-template-id'),
  btnSyncId: document.getElementById('btn-sync-id'),
  collection: document.getElementById('input-collection'),
  setCode: document.getElementById('input-set-code'),
  mana: document.getElementById('input-mana'),
  manaDisplay: document.getElementById('mana-display'),

  quality: document.getElementById('input-quality'),
  tribeInput: document.getElementById('input-tribe'),
  btnAddTribe: document.getElementById('btn-add-tribe'),
  tribesChips: document.getElementById('tribes-chips'),
  tribeSuggestions: document.querySelectorAll('#tribe-suggestions .suggest-chip'),

  keywordButtons: document.querySelectorAll('#keyword-buttons .keyword-btn'),
  keywordsCount: document.getElementById('keywords-count'),
  btnClearKeywords: document.getElementById('btn-clear-keywords'),

  statsSection: document.getElementById('stats-section'),
  fieldAttack: document.getElementById('field-attack'),
  fieldDefense: document.getElementById('field-defense'),
  labelAttack: document.getElementById('label-attack'),
  labelDefense: document.getElementById('label-defense'),
  attack: document.getElementById('input-attack'),
  defense: document.getElementById('input-defense'),
  speedWrap: document.getElementById('speed-wrap'),
  speed: document.getElementById('input-speed'),
  speedToggleLabel: document.getElementById('speed-toggle-label'),
  stepButtons: document.querySelectorAll('[data-step-target]'),

  abilityName: document.getElementById('input-ability-name'),
  abilityTrigger: document.getElementById('input-ability-trigger'),
  effectId: document.getElementById('input-effect-id'),
  description: document.getElementById('input-description'),
  flavor: document.getElementById('input-flavor'),

  dropzone: document.getElementById('image-dropzone'),
  btnPickImage: document.getElementById('btn-pick-image'),
  btnClearImage: document.getElementById('btn-clear-image'),
  imageFile: document.getElementById('input-image-file'),
  imageUrl: document.getElementById('input-image-url'),
  imagePosY: document.getElementById('input-image-pos-y'),
  posYVal: document.getElementById('pos-y-val'),
  imageZoom: document.getElementById('input-image-zoom'),
  zoomVal: document.getElementById('zoom-val'),

  previewBackendBadge: document.getElementById('preview-backend-badge'),
  cardPreview: document.getElementById('card-preview'),
  pcRarityBar: document.getElementById('pc-rarity-bar'),
  pcCost: document.getElementById('pc-cost'),
  pcName: document.getElementById('pc-name'),
  pcCategory: document.getElementById('pc-category'),
  pcRarityTag: document.getElementById('pc-rarity-tag'),
  pcArt: document.getElementById('pc-art'),
  pcTribes: document.getElementById('pc-tribes'),
  pcCollection: document.getElementById('pc-collection'),
  pcKeywords: document.getElementById('pc-keywords'),
  pcAbilityBox: document.getElementById('pc-ability-box'),
  pcAbilityHead: document.getElementById('pc-ability-head'),
  pcAbilityDesc: document.getElementById('pc-ability-desc'),
  pcDesc: document.getElementById('pc-desc'),
  pcFlavor: document.getElementById('pc-flavor'),
  pcQuality: document.getElementById('pc-quality'),
  pcSetCode: document.getElementById('pc-set-code'),
  pcFooter: document.getElementById('pc-footer'),

  codeOutput: document.getElementById('code-output'),
  btnCopyCode: document.getElementById('btn-copy-code'),
  btnDownloadJson: document.getElementById('btn-download-json'),
  btnDownloadRust: document.getElementById('btn-download-rust'),
  btnDownloadPng: document.getElementById('btn-download-png'),

  btnNewCard: document.getElementById('btn-new-card'),
  btnSaveLibrary: document.getElementById('btn-save-library'),
  importJsonInput: document.getElementById('import-json-input'),

  libraryCount: document.getElementById('library-count'),
  libraryEmpty: document.getElementById('library-empty'),
  libraryGrid: document.getElementById('library-grid'),
  btnExportBatchBackend: document.getElementById('btn-export-batch-backend'),
  btnExportBatchBuilder: document.getElementById('btn-export-batch-builder'),
  btnExportBatchRust: document.getElementById('btn-export-batch-rust'),
};

function showNotice(message, type = 'ok') {
  el.noticeText.textContent = message;
  el.notice.className = `notice ${type === 'error' ? 'notice-error' : 'notice-ok'}`;
}

function hideNotice() {
  el.notice.classList.add('hidden');
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderHighlightedTextHtml(text) {
  return tokenizeKeywordText(text)
    .map((token) =>
      token.isKeyword
        ? `<mark class="pc-kw-highlight">${escapeHtml(token.text)}</mark>`
        : escapeHtml(token.text)
    )
    .join('');
}

function syncKeywordsUi() {
  const activeList = normalizeKeywords(currentCard.keywords);
  currentCard.keywords = activeList;
  const selected = new Set(activeList.map((k) => k.toLowerCase()));
  el.keywordButtons.forEach((btn) => {
    const active = selected.has((btn.dataset.keyword || '').toLowerCase());
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  const count = selected.size;
  el.keywordsCount.textContent = count === 1 ? '1 selecionada' : `${count} selecionadas`;
  el.btnClearKeywords.classList.toggle('hidden', count === 0);
}

function renderArtPlaceholderSvg(category) {
  if (category === 'Criatura') {
    return `
      <svg width="88" height="88" viewBox="0 0 64 64" fill="none" stroke="#0F1E36" stroke-width="3.2" stroke-linejoin="miter">
        <polygon points="32,6 56,22 46,56 18,56 8,22" fill="#4A9BF5" />
        <rect x="21" y="25" width="7" height="7" fill="#0F1E36" stroke="none" />
        <rect x="36" y="25" width="7" height="7" fill="#0F1E36" stroke="none" />
        <path d="M22 42H42" />
      </svg>`;
  }
  if (category === 'Arma') {
    return `
      <svg width="88" height="88" viewBox="0 0 64 64" fill="none" stroke="#0F1E36" stroke-width="3.4" stroke-linejoin="miter">
        <path d="M52 12L20 44L12 52" />
        <path d="M28 28L40 40" />
        <polygon points="52,12 36,12 52,28" fill="#FFC400" />
      </svg>`;
  }
  if (category === 'Utilitario') {
    return `
      <svg width="88" height="88" viewBox="0 0 64 64" fill="none" stroke="#0F1E36" stroke-width="3.2" stroke-linejoin="miter">
        <polygon points="32,6 54,32 32,58 10,32" fill="#3178C6" />
        <polygon points="32,18 44,32 32,46 20,32" fill="#FFC400" />
      </svg>`;
  }
  if (category === 'Terreno') {
    return `
      <svg width="96" height="88" viewBox="0 0 72 64" fill="none" stroke="#0F1E36" stroke-width="3.2" stroke-linejoin="miter">
        <polygon points="6,54 26,14 42,38 52,24 66,54" fill="#00C885" />
      </svg>`;
  }
  if (category === 'Comandante') {
    return `
      <svg width="88" height="88" viewBox="0 0 64 64" fill="none" stroke="#0F1E36" stroke-width="3.2" stroke-linejoin="miter">
        <polygon points="10,48 14,18 26,30 32,12 38,30 50,18 54,48" fill="#FFC400" />
      </svg>`;
  }
  return `
    <svg width="88" height="88" viewBox="0 0 64 64" fill="none" stroke="#0F1E36" stroke-width="3.2" stroke-linejoin="miter">
      <path d="M22 10H42" />
      <path d="M25 10V24L13 54H51L39 24V10" fill="#00C885" />
      <path d="M18 42H46" />
    </svg>`;
}

function swordSvg(color = '#FFFFFF') {
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="square"><path d="M14.5 3L21 9.5L10 20.5L3.5 14L14.5 3Z" /><path d="M7 17L3 21" /></svg>`;
}

function shieldSvg(color = '#0F1E36') {
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="square"><path d="M12 3L20 6V12C20 16.5 16.5 19.8 12 21C7.5 19.8 4 16.5 4 12V6L12 3Z" /></svg>`;
}

function syncFormFromState() {
  el.categoryButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.category === currentCard.category);
  });
  el.rarityButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.rarity === currentCard.rarity);
  });

  el.name.value = currentCard.name;
  el.templateId.value = currentCard.templateId;
  el.collection.value = currentCard.collection;
  el.setCode.value = currentCard.setCode;
  el.mana.value = String(currentCard.manaCost);
  el.manaDisplay.textContent = String(currentCard.manaCost);

  el.quality.value = currentCard.quality;
  syncKeywordsUi();

  el.attack.value = String(currentCard.attack);
  el.defense.value = String(currentCard.defense);
  el.speed.checked = Boolean(currentCard.hasVelocidade);
  el.speedToggleLabel.classList.toggle('checked', Boolean(currentCard.hasVelocidade));

  el.abilityName.value = currentCard.abilityName;
  el.abilityTrigger.value = currentCard.abilityTrigger;
  el.effectId.value = currentCard.effectId;
  el.description.value = currentCard.description;
  el.flavor.value = currentCard.flavorText;

  el.imageUrl.value = currentCard.imageUrl;
  el.imagePosY.value = String(currentCard.imagePosY);
  el.posYVal.textContent = String(currentCard.imagePosY);
  el.imageZoom.value = String(currentCard.imageZoom);
  el.zoomVal.textContent = String(currentCard.imageZoom);
  el.btnClearImage.classList.toggle('hidden', !currentCard.imageData && !currentCard.imageUrl);

  updateCategoryFieldsVisibility();
  renderTribesChips();
  renderPreviewAndExport();
}

function updateCategoryFieldsVisibility() {
  const cat = currentCard.category;
  const hasStats = cat === 'Criatura' || cat === 'Arma' || cat === 'Comandante';
  el.statsSection.classList.toggle('hidden', !hasStats);

  if (cat === 'Criatura') {
    el.fieldAttack.classList.remove('hidden');
    el.fieldDefense.classList.remove('hidden');
    el.labelAttack.textContent = 'Ataque Base';
    el.labelDefense.textContent = 'Defesa / Vida Base';
    el.speedWrap.classList.remove('hidden');
  } else if (cat === 'Arma') {
    el.fieldAttack.classList.remove('hidden');
    el.fieldDefense.classList.remove('hidden');
    el.labelAttack.textContent = 'Bônus de Ataque (+/-)';
    el.labelDefense.textContent = 'Bônus de Defesa / Vida (+/-)';
    el.speedWrap.classList.add('hidden');
  } else if (cat === 'Comandante') {
    el.fieldAttack.classList.add('hidden');
    el.fieldDefense.classList.remove('hidden');
    el.labelDefense.textContent = 'Vida Base do Jogador';
    el.speedWrap.classList.add('hidden');
  }
}

function renderTribesChips() {
  el.tribesChips.innerHTML = '';
  for (const tribe of currentCard.tribes) {
    const span = document.createElement('span');
    span.className = 'chip';
    span.innerHTML = `${escapeHtml(tribe)} <button type="button" aria-label="Remover ${escapeHtml(tribe)}">x</button>`;
    span.querySelector('button').addEventListener('click', () => {
      currentCard.tribes = currentCard.tribes.filter((t) => t !== tribe);
      if (autoTemplateId) {
        currentCard.templateId = buildTemplateId(currentCard);
        el.templateId.value = currentCard.templateId;
      }
      renderTribesChips();
      renderPreviewAndExport();
    });
    el.tribesChips.appendChild(span);
  }
}

function addTribe(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return;
  const exists = currentCard.tribes.some((t) => t.toLowerCase() === clean.toLowerCase());
  if (exists || currentCard.tribes.length >= 4) return;
  currentCard.tribes.push(clean);
  if (autoTemplateId) {
    currentCard.templateId = buildTemplateId(currentCard);
    el.templateId.value = currentCard.templateId;
  }
  renderTribesChips();
  renderPreviewAndExport();
}

function getActiveExportString() {
  if (activeExportTab === 'backend-json') {
    return JSON.stringify(toBackendCard(currentCard), null, 2);
  }
  if (activeExportTab === 'builder-json') {
    return JSON.stringify(toBuilderExport(currentCard), null, 2);
  }
  return toRustSnippet(currentCard);
}

function renderPreviewAndExport() {
  const rarityColor = RARITY_COLORS[currentCard.rarity] || '#64748B';
  const darkRarity = currentCard.rarity === 'Lendaria' || currentCard.rarity === 'Incomum';

  el.previewBackendBadge.textContent = `CardType::${getBackendCardTypeVariant(currentCard.category)}`;
  el.cardPreview.style.setProperty('--pc-rarity', rarityColor);
  el.pcRarityBar.style.backgroundColor = rarityColor;
  el.pcRarityTag.textContent = RARITY_LABELS[currentCard.rarity] || currentCard.rarity;
  el.pcRarityTag.classList.toggle('dark-ink', darkRarity);

  el.pcCost.textContent = String(currentCard.manaCost);
  el.pcName.textContent = currentCard.name.trim() || 'Carta Sem Nome';
  el.pcCategory.textContent = CATEGORY_LABELS[currentCard.category] || currentCard.category;

  // Arte
  const imgSrc = currentCard.imageData || currentCard.imageUrl;
  const speedBadge =
    currentCard.category === 'Criatura' && currentCard.hasVelocidade
      ? '<span class="pc-speed-tag">VEL</span>'
      : '';
  if (imgSrc) {
    el.pcArt.innerHTML = `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(currentCard.name)}" style="object-position: 50% ${currentCard.imagePosY}%; transform: scale(${currentCard.imageZoom / 100});" />${speedBadge}`;
  } else {
    el.pcArt.innerHTML = `${renderArtPlaceholderSvg(currentCard.category)}${speedBadge}`;
  }

  el.pcTribes.textContent = currentCard.tribes.length > 0 ? currentCard.tribes.join(' / ') : 'Sem tribo';
  el.pcCollection.textContent = currentCard.collection.trim() || 'Base Set';

  // Palavras-chave selecionadas
  const activeKeywords = normalizeKeywords(currentCard.keywords);
  if (activeKeywords.length > 0) {
    el.pcKeywords.innerHTML = activeKeywords
      .map((kw) => `<span class="pc-keyword-tag">${escapeHtml(kw)}</span>`)
      .join('');
    el.pcKeywords.classList.remove('hidden');
  } else {
    el.pcKeywords.innerHTML = '';
    el.pcKeywords.classList.add('hidden');
  }

  // Habilidade e Descrição (com palavras-chave destacadas no texto)
  const hasAbilityHeader = Boolean(currentCard.abilityName.trim() || currentCard.abilityTrigger);
  const descTrimmed = currentCard.description.trim();
  if (hasAbilityHeader) {
    const headParts = [currentCard.abilityTrigger, currentCard.abilityName.trim()].filter(Boolean);
    el.pcAbilityHead.textContent = headParts.join(' — ');
    el.pcAbilityDesc.innerHTML = renderHighlightedTextHtml(descTrimmed || 'Descreva o efeito da habilidade.');
    el.pcAbilityBox.classList.remove('hidden');
    el.pcDesc.classList.add('hidden');
  } else {
    el.pcAbilityBox.classList.add('hidden');
    if (descTrimmed) {
      el.pcDesc.innerHTML = renderHighlightedTextHtml(descTrimmed);
      el.pcDesc.classList.remove('hidden');
    } else if (activeKeywords.length > 0) {
      el.pcDesc.innerHTML = '';
      el.pcDesc.classList.add('hidden');
    } else {
      el.pcDesc.textContent = 'Sem descrição adicionada.';
      el.pcDesc.classList.remove('hidden');
    }
  }

  if (currentCard.flavorText.trim()) {
    el.pcFlavor.textContent = `"${currentCard.flavorText.trim()}"`;
    el.pcFlavor.classList.remove('hidden');
  } else {
    el.pcFlavor.classList.add('hidden');
  }

  el.pcQuality.textContent = `Qualidade: ${QUALITY_LABELS[currentCard.quality] || currentCard.quality}`;
  el.pcSetCode.textContent = currentCard.setCode.trim() || 'CUSTOM-001';

  // Rodapé ATK/DEF ou Efeito
  if (currentCard.category === 'Criatura' || currentCard.category === 'Arma') {
    const prefix = currentCard.category === 'Arma' ? '+' : '';
    el.pcFooter.className = 'pc-footer';
    el.pcFooter.innerHTML = `
      <span class="pc-stat pc-stat-atk">${swordSvg('#FFFFFF')} ${prefix}${currentCard.attack}</span>
      <span class="pc-stat pc-stat-def">${shieldSvg('#0F1E36')} ${prefix}${currentCard.defense}</span>
    `;
  } else if (currentCard.category === 'Comandante') {
    el.pcFooter.className = 'pc-footer-single';
    el.pcFooter.style.backgroundColor = 'var(--mint)';
    el.pcFooter.innerHTML = `${shieldSvg('#0F1E36')} VIDA BASE ${currentCard.defense}`;
  } else {
    el.pcFooter.className = 'pc-footer-single';
    el.pcFooter.style.backgroundColor = 'var(--gold)';
    const effectLabel = (currentCard.effectId || 'EFEITO').toUpperCase();
    const prefix =
      currentCard.category === 'Terreno'
        ? 'TERRENO'
        : currentCard.category === 'Utilitario'
          ? 'MAGIA'
          : 'ITEM';
    el.pcFooter.textContent = `${prefix}: ${effectLabel}`;
  }

  // Output de código
  el.codeOutput.textContent = getActiveExportString();
}

function renderLibrary() {
  el.libraryCount.textContent = String(library.length);
  el.libraryEmpty.classList.toggle('hidden', library.length > 0);
  el.libraryGrid.innerHTML = '';

  for (const item of library) {
    const div = document.createElement('div');
    div.className = 'mini-card';
    const rColor = RARITY_COLORS[item.rarity] || '#64748B';
    const statsText =
      item.category === 'Criatura' || item.category === 'Arma'
        ? `ATK ${item.attack} / DEF ${item.defense}`
        : CATEGORY_LABELS[item.category] || item.category;
    const itemKeywords = normalizeKeywords(item.keywords);
    const keywordsHtml =
      itemKeywords.length > 0
        ? `<div class="mini-card-keywords">${itemKeywords
            .map((kw) => `<span class="mini-kw-tag">${escapeHtml(kw)}</span>`)
            .join('')}</div>`
        : '';

    div.innerHTML = `
      <div class="mini-card-bar" style="background-color: ${rColor}"></div>
      <div class="mini-card-body">
        <div class="mini-card-top">
          <strong style="font-size: 0.92rem; line-height: 1.15">${escapeHtml(item.name)}</strong>
          <span class="mini-card-cost">${item.manaCost}</span>
        </div>
        <div style="font-size: 0.72rem; font-weight: 700; color: var(--ink-muted); text-transform: uppercase">
          ${escapeHtml(item.collection || 'Base Set')} / ${escapeHtml(RARITY_LABELS[item.rarity] || item.rarity)}
        </div>
        ${keywordsHtml}
        <div style="font-size: 0.76rem; font-weight: 700; margin-top: auto">${escapeHtml(statsText)}</div>
      </div>
      <div class="mini-card-actions">
        <button type="button" class="btn btn-sm btn-primary" data-action="edit">Editar</button>
        <button type="button" class="btn btn-sm" data-action="dup">Duplicar</button>
        <button type="button" class="btn btn-sm btn-flat" data-action="del">Excluir</button>
      </div>
    `;

    div.querySelector('[data-action="edit"]').addEventListener('click', () => {
      currentCard = structuredClone(item);
      currentCard.keywords = normalizeKeywords(currentCard.keywords);
      delete currentCard.mutations;
      autoTemplateId = false;
      syncFormFromState();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showNotice(`Editando "${item.name}".`);
    });

    div.querySelector('[data-action="dup"]').addEventListener('click', () => {
      const copy = structuredClone(item);
      copy.id = generateUuid();
      copy.name = `${item.name} (Cópia)`;
      copy.templateId = buildTemplateId(copy);
      library.unshift(copy);
      persistLibrary();
      renderLibrary();
      showNotice(`Carta "${item.name}" duplicada na coleção.`);
    });

    div.querySelector('[data-action="del"]').addEventListener('click', () => {
      library = library.filter((c) => c.id !== item.id);
      persistLibrary();
      renderLibrary();
      showNotice(`Carta "${item.name}" removida da coleção.`);
    });

    el.libraryGrid.appendChild(div);
  }
}

function downloadFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function handleImageFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    showNotice('Selecione um arquivo de imagem válido (PNG, JPG, WEBP).', 'error');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    currentCard.imageData = String(reader.result || '');
    currentCard.imageUrl = '';
    el.imageUrl.value = '';
    el.btnClearImage.classList.remove('hidden');
    renderPreviewAndExport();
    showNotice('Imagem carregada na carta.');
  };
  reader.readAsDataURL(file);
}

// ==================== EVENT LISTENERS ====================
el.noticeClose.addEventListener('click', hideNotice);

el.presetButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    currentCard = createCardFromPreset(btn.dataset.preset);
    autoTemplateId = true;
    syncFormFromState();
    showNotice(`Exemplo "${currentCard.name}" carregado.`);
  });
});

el.categoryButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    currentCard.category = btn.dataset.category;
    if (currentCard.category === 'Comandante' && currentCard.defense < 500) {
      currentCard.defense = 1000;
      el.defense.value = '1000';
    }
    el.categoryButtons.forEach((b) => b.classList.toggle('active', b === btn));
    updateCategoryFieldsVisibility();
    renderPreviewAndExport();
  });
});

el.rarityButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    currentCard.rarity = btn.dataset.rarity;
    el.rarityButtons.forEach((b) => b.classList.toggle('active', b === btn));
    renderPreviewAndExport();
  });
});

el.name.addEventListener('input', () => {
  currentCard.name = el.name.value;
  if (autoTemplateId) {
    currentCard.templateId = buildTemplateId(currentCard);
    el.templateId.value = currentCard.templateId;
  }
  renderPreviewAndExport();
});

el.templateId.addEventListener('input', () => {
  autoTemplateId = false;
  currentCard.templateId = el.templateId.value;
  renderPreviewAndExport();
});

el.btnSyncId.addEventListener('click', () => {
  autoTemplateId = true;
  currentCard.templateId = buildTemplateId(currentCard);
  el.templateId.value = currentCard.templateId;
  renderPreviewAndExport();
});

el.collection.addEventListener('input', () => {
  currentCard.collection = el.collection.value;
  if (autoTemplateId) {
    currentCard.templateId = buildTemplateId(currentCard);
    el.templateId.value = currentCard.templateId;
  }
  renderPreviewAndExport();
});

el.setCode.addEventListener('input', () => {
  currentCard.setCode = el.setCode.value;
  renderPreviewAndExport();
});

el.mana.addEventListener('input', () => {
  currentCard.manaCost = Number(el.mana.value);
  el.manaDisplay.textContent = el.mana.value;
  renderPreviewAndExport();
});

el.quality.addEventListener('change', () => {
  currentCard.quality = el.quality.value;
  renderPreviewAndExport();
});

el.keywordButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const kw = btn.dataset.keyword;
    if (!kw) return;
    const list = normalizeKeywords(currentCard.keywords);
    const idx = list.findIndex((item) => item.toLowerCase() === kw.toLowerCase());
    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      list.push(kw);
    }
    currentCard.keywords = list;
    syncKeywordsUi();
    renderPreviewAndExport();
  });
});

el.btnClearKeywords.addEventListener('click', () => {
  currentCard.keywords = [];
  syncKeywordsUi();
  renderPreviewAndExport();
});

el.btnAddTribe.addEventListener('click', () => {
  addTribe(el.tribeInput.value);
  el.tribeInput.value = '';
});

el.tribeInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    addTribe(el.tribeInput.value);
    el.tribeInput.value = '';
  }
});

el.tribeSuggestions.forEach((btn) => {
  btn.addEventListener('click', () => addTribe(btn.dataset.tribe));
});

el.attack.addEventListener('input', () => {
  currentCard.attack = Number(el.attack.value) || 0;
  renderPreviewAndExport();
});

el.defense.addEventListener('input', () => {
  currentCard.defense = Number(el.defense.value) || 0;
  renderPreviewAndExport();
});

el.stepButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const delta = Number(btn.dataset.step);
    const target = btn.dataset.stepTarget;
    if (target === 'attack') {
      const min = currentCard.category === 'Arma' ? -500 : 0;
      currentCard.attack = Math.max(min, (Number(currentCard.attack) || 0) + delta);
      el.attack.value = String(currentCard.attack);
    } else {
      const min = currentCard.category === 'Arma' ? -500 : 10;
      currentCard.defense = Math.max(min, (Number(currentCard.defense) || 0) + delta);
      el.defense.value = String(currentCard.defense);
    }
    renderPreviewAndExport();
  });
});

el.speed.addEventListener('change', () => {
  currentCard.hasVelocidade = el.speed.checked;
  el.speedToggleLabel.classList.toggle('checked', el.speed.checked);
  renderPreviewAndExport();
});

el.abilityName.addEventListener('input', () => {
  currentCard.abilityName = el.abilityName.value;
  renderPreviewAndExport();
});

el.abilityTrigger.addEventListener('change', () => {
  currentCard.abilityTrigger = el.abilityTrigger.value;
  renderPreviewAndExport();
});

el.effectId.addEventListener('input', () => {
  currentCard.effectId = el.effectId.value;
  renderPreviewAndExport();
});

el.description.addEventListener('input', () => {
  currentCard.description = el.description.value;
  renderPreviewAndExport();
});

el.flavor.addEventListener('input', () => {
  currentCard.flavorText = el.flavor.value;
  renderPreviewAndExport();
});

// Imagem
el.btnPickImage.addEventListener('click', (e) => {
  e.stopPropagation();
  el.imageFile.click();
});
el.dropzone.addEventListener('click', () => el.imageFile.click());
el.imageFile.addEventListener('change', () => {
  if (el.imageFile.files?.[0]) handleImageFile(el.imageFile.files[0]);
});
el.dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  el.dropzone.classList.add('dragover');
});
el.dropzone.addEventListener('dragleave', () => el.dropzone.classList.remove('dragover'));
el.dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  el.dropzone.classList.remove('dragover');
  if (e.dataTransfer?.files?.[0]) handleImageFile(e.dataTransfer.files[0]);
});
el.imageUrl.addEventListener('input', () => {
  currentCard.imageUrl = el.imageUrl.value.trim();
  if (currentCard.imageUrl) currentCard.imageData = '';
  el.btnClearImage.classList.toggle('hidden', !currentCard.imageData && !currentCard.imageUrl);
  renderPreviewAndExport();
});
el.btnClearImage.addEventListener('click', (e) => {
  e.stopPropagation();
  currentCard.imageData = '';
  currentCard.imageUrl = '';
  el.imageUrl.value = '';
  el.imageFile.value = '';
  el.btnClearImage.classList.add('hidden');
  renderPreviewAndExport();
});
el.imagePosY.addEventListener('input', () => {
  currentCard.imagePosY = Number(el.imagePosY.value);
  el.posYVal.textContent = el.imagePosY.value;
  renderPreviewAndExport();
});
el.imageZoom.addEventListener('input', () => {
  currentCard.imageZoom = Number(el.imageZoom.value);
  el.zoomVal.textContent = el.imageZoom.value;
  renderPreviewAndExport();
});

// Abas e ações de exportação
el.exportTabs.forEach((tabBtn) => {
  tabBtn.addEventListener('click', () => {
    activeExportTab = tabBtn.dataset.exportTab;
    el.exportTabs.forEach((b) => b.classList.toggle('active', b === tabBtn));
    renderPreviewAndExport();
  });
});

el.btnCopyCode.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(getActiveExportString());
    showNotice('Código copiado para a área de transferência.');
  } catch {
    showNotice('Não foi possível acessar a área de transferência.', 'error');
  }
});

el.btnDownloadJson.addEventListener('click', () => {
  const isFull = activeExportTab === 'builder-json';
  const payload = isFull ? toBuilderExport(currentCard) : toBackendCard(currentCard);
  const suffix = isFull ? 'builder' : 'backend';
  downloadFile(
    `${slugify(currentCard.name)}_${suffix}.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8'
  );
  showNotice(`Arquivo .json (${suffix}) baixado.`);
});

el.btnDownloadRust.addEventListener('click', () => {
  downloadFile(`${slugify(currentCard.name)}.rs`, toRustSnippet(currentCard));
  showNotice('Snippet .rs baixado.');
});

el.btnDownloadPng.addEventListener('click', async () => {
  try {
    await downloadCardPng(currentCard);
    showNotice('Carta exportada em PNG (750x1050).');
  } catch {
    showNotice('Falha ao gerar PNG. Se usou URL externa, tente enviar o arquivo local.', 'error');
  }
});

// Coleção & Importação
el.btnNewCard.addEventListener('click', () => {
  currentCard = {
    id: generateUuid(),
    name: '',
    templateId: 'custom_nova_carta',
    category: 'Criatura',
    manaCost: 2,
    rarity: 'Comum',
    quality: 'Boa',
    collection: currentCard.collection || 'Base Set',
    setCode: `SET-${String(library.length + 1).padStart(3, '0')}`,
    tribes: [],
    keywords: [],
    attack: 150,
    defense: 200,
    hasVelocidade: false,
    abilityName: '',
    abilityTrigger: '',
    effectId: '',
    description: '',
    flavorText: '',
    imageData: '',
    imageUrl: '',
    imagePosY: 50,
    imageZoom: 100,
  };
  autoTemplateId = true;
  syncFormFromState();
  showNotice('Nova carta em branco iniciada.');
});

el.btnSaveLibrary.addEventListener('click', () => {
  const idx = library.findIndex((c) => c.id === currentCard.id);
  const snapshot = structuredClone(currentCard);
  if (idx >= 0) {
    library[idx] = snapshot;
    showNotice(`Carta "${snapshot.name || 'Sem Nome'}" atualizada na coleção.`);
  } else {
    library.unshift(snapshot);
    showNotice(`Carta "${snapshot.name || 'Sem Nome'}" salva na coleção.`);
  }
  persistLibrary();
  renderLibrary();
});

el.importJsonInput.addEventListener('change', async () => {
  const file = el.importJsonInput.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    const items = Array.isArray(data) ? data : data.cards && Array.isArray(data.cards) ? data.cards : [data];
    const imported = items.map(normalizeImportedCard).filter(Boolean);
    if (imported.length === 0) {
      showNotice('Formato JSON não reconhecido para cartas do Infinity Shards.', 'error');
      return;
    }
    if (imported.length === 1) {
      currentCard = imported[0];
      autoTemplateId = false;
      syncFormFromState();
      showNotice(`Carta "${currentCard.name}" importada no editor.`);
    } else {
      library = [...imported, ...library];
      currentCard = structuredClone(imported[0]);
      autoTemplateId = false;
      persistLibrary();
      syncFormFromState();
      renderLibrary();
      showNotice(`${imported.length} cartas importadas para sua coleção.`);
    }
  } catch {
    showNotice('Erro ao ler arquivo JSON.', 'error');
  } finally {
    el.importJsonInput.value = '';
  }
});

el.btnExportBatchBackend.addEventListener('click', () => {
  if (library.length === 0) return showNotice('Salve ao menos 1 carta na coleção primeiro.', 'error');
  const data = library.map(toBackendCard);
  downloadFile('infinity_shards_set_backend.json', JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
  showNotice(`Set exportado (${data.length} cartas em JSON Backend).`);
});

el.btnExportBatchBuilder.addEventListener('click', () => {
  if (library.length === 0) return showNotice('Salve ao menos 1 carta na coleção primeiro.', 'error');
  const data = library.map(toBuilderExport);
  downloadFile('infinity_shards_set_completo.json', JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
  showNotice(`Set completo exportado (${data.length} cartas).`);
});

el.btnExportBatchRust.addEventListener('click', () => {
  if (library.length === 0) return showNotice('Salve ao menos 1 carta na coleção primeiro.', 'error');
  const setName = library[0]?.collection || 'custom_set';
  downloadFile(`${slugify(setName)}_cards.rs`, toBatchRustModule(library, setName));
  showNotice(`Módulo Rust exportado com ${library.length} cartas.`);
});

// Inicialização
syncFormFromState();
renderLibrary();
