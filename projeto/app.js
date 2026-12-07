const DATABASE_NAME = 'ecompra-db';
const DATABASE_VERSION = 1;
const PRODUCT_STORE = 'products';
const CART_STORE = 'cart';
const PAGE = document.body.dataset.page;
let cameraStream;
let capturedPhoto = '';

const database = openDatabase();
initialize();

async function initialize() {
  registerServiceWorker();
  try {
    await database;
    await updateCartCount();
    if (PAGE === 'catalog' || PAGE === 'favorites') {
      await renderCatalog();
      if (PAGE === 'catalog') {
        document.querySelector('#catalog-search').addEventListener('input', renderCatalog);
        document.querySelector('#enable-notifications').addEventListener('click', enableNotifications);
      }
      document.querySelector('#product-grid').addEventListener('click', handleProductAction);
    }
    if (PAGE === 'add') initializeProductForm();
    if (PAGE === 'cart') initializeCart();
  } catch (error) {
    showStatus(`Não foi possível abrir os dados locais: ${error.message}`);
  }
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('Este navegador não oferece suporte ao IndexedDB.'));
      return;
    }
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PRODUCT_STORE)) {
        db.createObjectStore(PRODUCT_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(CART_STORE)) {
        db.createObjectStore(CART_STORE, { keyPath: 'productId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Falha ao abrir o banco de dados.'));
    request.onblocked = () => reject(new Error('Feche outras abas do Ecompra e tente novamente.'));
  });
}

async function databaseRequest(storeNames, mode, action) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeNames, mode);
    let result;
    let operationError;
    try {
      const request = action(transaction);
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => { operationError = request.error; };
    } catch (error) {
      operationError = error;
      transaction.abort();
    }
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(operationError || transaction.error || new Error('Falha ao salvar os dados.'));
    transaction.onabort = () => reject(operationError || transaction.error || new Error('A operação com os dados foi cancelada.'));
  });
}

function getProducts() {
  return databaseRequest([PRODUCT_STORE], 'readonly', (tx) => tx.objectStore(PRODUCT_STORE).getAll());
}

function getCartItems() {
  return databaseRequest([CART_STORE], 'readonly', (tx) => tx.objectStore(CART_STORE).getAll());
}

function showStatus(message) {
  const status = document.querySelector('#page-status');
  if (status) status.textContent = message;
}

async function updateCartCount() {
  const cart = await getCartItems();
  const count = cart.reduce((total, item) => total + item.quantity, 0);
  document.querySelectorAll('[data-cart-count]').forEach((element) => {
    element.textContent = String(count);
  });
}

async function renderCatalog() {
  const grid = document.querySelector('#product-grid');
  let products = await getProducts();
  if (PAGE === 'favorites') products = products.filter((product) => product.favorite);
  if (PAGE === 'catalog') {
    const query = document.querySelector('#catalog-search').value.trim().toLocaleLowerCase('pt-BR');
    products = products.filter((product) =>
      `${product.name} ${product.description}`.toLocaleLowerCase('pt-BR').includes(query)
    );
    const total = await getProducts();
    document.querySelector('#catalog-summary').textContent =
      `${total.length} ${total.length === 1 ? 'produto cadastrado' : 'produtos cadastrados'}`;
  }
  grid.replaceChildren();
  if (!products.length) {
    grid.appendChild(createEmptyState(
      PAGE === 'favorites' ? 'Ainda sem favoritos' : 'Sua vitrine está esperando',
      PAGE === 'favorites'
        ? 'Toque no coração de um produto para encontrá-lo aqui.'
        : 'Cadastre seu primeiro produto e organize suas compras.',
      PAGE === 'favorites' ? './index.html' : './adicionar.html',
      PAGE === 'favorites' ? 'Explorar produtos' : 'Adicionar produto'
    ));
    return;
  }
  products.sort((first, second) => first.name.localeCompare(second.name, 'pt-BR'));
  const cart = await getCartItems();
  const cartQuantities = new Map(cart.map((item) => [item.productId, item.quantity]));
  products.forEach((product) => grid.appendChild(createProductCard(product, cartQuantities)));
}

function createEmptyState(title, message, href, action) {
  const element = document.createElement('div');
  element.className = 'empty-state';
  const icon = document.createElement('span');
  icon.className = 'empty-state-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = PAGE === 'favorites' ? '♡' : '🛍️';
  const heading = document.createElement('h2');
  heading.textContent = title;
  const description = document.createElement('p');
  description.textContent = message;
  const link = document.createElement('a');
  link.className = 'button button-primary';
  link.href = href;
  link.textContent = action;
  element.append(icon, heading, description, link);
  return element;
}

function createProductCard(product, cartQuantities) {
  const card = document.createElement('article');
  card.className = 'product-card';
  const photo = document.createElement('div');
  photo.className = 'product-photo';
  if (product.photo) {
    const image = document.createElement('img');
    image.src = product.photo;
    image.alt = product.name;
    photo.appendChild(image);
  } else {
    const placeholder = document.createElement('span');
    placeholder.className = 'product-placeholder';
    placeholder.setAttribute('aria-hidden', 'true');
    placeholder.textContent = '🛍️';
    photo.appendChild(placeholder);
  }
  const favorite = document.createElement('button');
  favorite.className = 'favorite-toggle';
  favorite.type = 'button';
  favorite.dataset.action = 'favorite';
  favorite.dataset.id = product.id;
  favorite.setAttribute('aria-pressed', String(Boolean(product.favorite)));
  favorite.setAttribute('aria-label', product.favorite ? `Remover ${product.name} dos favoritos` : `Adicionar ${product.name} aos favoritos`);
  favorite.textContent = product.favorite ? '♥' : '♡';
  photo.appendChild(favorite);

  const info = document.createElement('div');
  info.className = 'product-info';
  const name = document.createElement('h3');
  name.textContent = product.name;
  const description = document.createElement('p');
  description.className = 'product-description';
  description.textContent = product.description || 'Sem descrição adicional';
  const meta = document.createElement('div');
  meta.className = 'product-meta';
  const price = document.createElement('strong');
  price.className = 'product-price';
  price.textContent = formatCurrency(product.price);
  const stock = document.createElement('span');
  stock.className = 'product-stock';
  stock.textContent = Number(product.stock) === 0 ? 'Sem estoque' : `${product.stock} disponível(is)`;
  meta.append(price, stock);
  const actions = document.createElement('div');
  actions.className = 'product-actions';
  const addButton = document.createElement('button');
  addButton.className = 'button button-primary';
  addButton.type = 'button';
  addButton.dataset.action = 'add-to-cart';
  addButton.dataset.id = product.id;
  const quantityInCart = cartQuantities.get(product.id) || 0;
  addButton.textContent = quantityInCart ? `Na lista (${quantityInCart}) · +1` : '＋ Adicionar à lista';
  addButton.disabled = Number(product.stock) === 0;
  actions.appendChild(addButton);
  info.append(name, description, meta, actions);
  card.append(photo, info);
  return card;
}

async function handleProductAction(event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  button.disabled = true;
  try {
    const products = await getProducts();
    const product = products.find((item) => item.id === button.dataset.id);
    if (!product) throw new Error('Este produto não está mais disponível.');
    if (button.dataset.action === 'favorite') {
      product.favorite = !product.favorite;
      await databaseRequest([PRODUCT_STORE], 'readwrite', (tx) => tx.objectStore(PRODUCT_STORE).put(product));
    } else if (button.dataset.action === 'add-to-cart') {
      const cart = await getCartItems();
      const existing = cart.find((item) => item.productId === product.id);
      if (existing && existing.quantity >= Number(product.stock)) {
        showStatus('A lista já atingiu a quantidade disponível deste produto.');
      } else {
        await databaseRequest([CART_STORE], 'readwrite', (tx) =>
          tx.objectStore(CART_STORE).put({ productId: product.id, quantity: (existing?.quantity || 0) + 1 })
        );
        showStatus(`${product.name} adicionado à lista.`);
      }
    }
    await renderCatalog();
    await updateCartCount();
  } catch (error) {
    showStatus(`Não foi possível atualizar o produto: ${error.message}`);
  }
}

function initializeProductForm() {
  const form = document.querySelector('#product-form');
  const video = document.querySelector('#camera-video');
  const imagePreview = document.querySelector('#photo-preview');
  const placeholder = document.querySelector('#camera-placeholder');
  const captureButton = document.querySelector('#capture-photo');
  const cameraStatus = document.querySelector('#camera-status');
  const canvas = document.querySelector('#photo-canvas');

  function showPhoto(dataUrl) {
    capturedPhoto = dataUrl;
    imagePreview.src = dataUrl;
    imagePreview.hidden = false;
    video.hidden = true;
    placeholder.hidden = true;
  }

  document.querySelector('#start-camera').addEventListener('click', async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraStatus.textContent = 'Câmera indisponível neste navegador. Você ainda pode escolher uma foto.';
      return;
    }
    if (!window.isSecureContext) {
      cameraStatus.textContent = 'A câmera requer HTTPS ou localhost. Você ainda pode escolher uma foto.';
      return;
    }
    try {
      stopCamera();
      cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      video.srcObject = cameraStream;
      video.hidden = false;
      imagePreview.hidden = true;
      placeholder.hidden = true;
      captureButton.disabled = false;
      cameraStatus.textContent = 'Câmera pronta. Enquadre o produto e capture a foto.';
    } catch (error) {
      cameraStatus.textContent = error.name === 'NotAllowedError'
        ? 'Acesso à câmera negado. Permita o uso da câmera ou escolha uma foto.'
        : `Não foi possível abrir a câmera: ${error.message}`;
    }
  });

  captureButton.addEventListener('click', () => {
    if (!video.videoWidth) {
      cameraStatus.textContent = 'A câmera ainda está carregando. Tente novamente em alguns instantes.';
      return;
    }
    drawResizedImage(canvas, video.videoWidth, video.videoHeight, (context, width, height) => {
      context.drawImage(video, 0, 0, width, height);
    });
    showPhoto(canvas.toDataURL('image/jpeg', 0.82));
    cameraStatus.textContent = 'Foto capturada. Ela será salva junto com o produto.';
    stopCamera();
    captureButton.disabled = true;
  });

  document.querySelector('#photo-file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      drawResizedImage(canvas, bitmap.width, bitmap.height, (context, width, height) => {
        context.drawImage(bitmap, 0, 0, width, height);
      });
      bitmap.close();
      showPhoto(canvas.toDataURL('image/jpeg', 0.82));
      cameraStatus.textContent = 'Foto selecionada. Ela será salva junto com o produto.';
      stopCamera();
      captureButton.disabled = true;
    } catch (error) {
      cameraStatus.textContent = `Não foi possível carregar essa imagem: ${error.message}`;
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = new FormData(form);
    const product = {
      id: createId(),
      name: String(values.get('name')).trim(),
      price: Number(values.get('price')),
      stock: Number(values.get('stock')),
      description: String(values.get('description')).trim(),
      photo: capturedPhoto,
      favorite: false,
      createdAt: new Date().toISOString(),
    };
    if (!product.name || !Number.isFinite(product.price) || product.price <= 0 ||
      !Number.isInteger(product.stock) || product.stock < 0) {
      showStatus('Confira o nome, o preço e a quantidade antes de salvar.');
      return;
    }
    const submitButton = form.querySelector('[type="submit"]');
    submitButton.disabled = true;
    try {
      await databaseRequest([PRODUCT_STORE], 'readwrite', (tx) => tx.objectStore(PRODUCT_STORE).add(product));
      showStatus('Produto salvo! Voltando para a vitrine…');
      await notifyProductAdded(product.name);
      window.location.assign('./index.html');
    } catch (error) {
      showStatus(`Não foi possível salvar o produto: ${error.message}`);
      submitButton.disabled = false;
    }
  });

  window.addEventListener('pagehide', stopCamera);
}

function drawResizedImage(canvas, sourceWidth, sourceHeight, draw) {
  const scale = Math.min(1, 1200 / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Não foi possível processar a foto.');
  draw(context, width, height);
}

function stopCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = undefined;
  }
}

async function enableNotifications() {
  if (!('Notification' in window)) {
    showStatus('Este navegador não oferece suporte a notificações.');
    return;
  }
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      showStatus(permission === 'denied'
        ? 'Notificações bloqueadas. Altere a permissão nas configurações do navegador.'
        : 'Permissão para notificações não concedida.');
      return;
    }
    showStatus('Avisos ativados. Você será avisado ao cadastrar um produto.');
  } catch (error) {
    showStatus(`Não foi possível ativar os avisos: ${error.message}`);
  }
}

async function notifyProductAdded(name) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    await registration.showNotification('Produto adicionado ao Ecompra', {
      body: `${name} já está na sua vitrine.`,
      icon: './icon.svg',
      badge: './icon.svg',
      tag: 'product-added',
    });
  } catch (error) {
    showStatus(`Produto salvo, mas não foi possível exibir o aviso: ${error.message}`);
  }
}

async function initializeCart() {
  document.querySelector('#cart-list').addEventListener('click', handleCartClick);
  document.querySelector('#cart-list').addEventListener('change', handleQuantityChange);
  document.querySelector('#clear-cart').addEventListener('click', clearCart);
  await renderCart();
}

async function renderCart() {
  const list = document.querySelector('#cart-list');
  const [cart, products] = await Promise.all([getCartItems(), getProducts()]);
  const productsById = new Map(products.map((product) => [product.id, product]));
  const availableItems = cart.filter((item) => productsById.has(item.productId));
  list.replaceChildren();
  let total = 0;
  availableItems.forEach((item) => {
    const product = productsById.get(item.productId);
    total += product.price * item.quantity;
    list.appendChild(createCartRow(product, item));
  });
  if (!availableItems.length) {
    list.appendChild(createEmptyState('Sua lista está vazia', 'Adicione produtos da vitrine para montar sua lista de compras.', './index.html', 'Explorar produtos'));
  }
  document.querySelector('#cart-total').textContent = formatCurrency(total);
  document.querySelector('#clear-cart').disabled = availableItems.length === 0;
  await updateCartCount();
}

function createCartRow(product, item) {
  const row = document.createElement('li');
  row.className = 'cart-item';
  const photo = document.createElement('div');
  photo.className = 'cart-photo';
  if (product.photo) {
    const image = document.createElement('img');
    image.src = product.photo;
    image.alt = '';
    photo.appendChild(image);
  } else {
    photo.textContent = '🛍️';
  }
  const details = document.createElement('div');
  const name = document.createElement('h2');
  name.textContent = product.name;
  const unitPrice = document.createElement('p');
  unitPrice.textContent = `${formatCurrency(product.price)} por unidade`;
  const controls = document.createElement('div');
  controls.className = 'cart-controls';
  const quantity = document.createElement('input');
  quantity.className = 'quantity-input';
  quantity.type = 'number';
  quantity.min = '1';
  quantity.max = String(Math.max(1, Number(product.stock)));
  quantity.value = String(item.quantity);
  quantity.setAttribute('aria-label', `Quantidade de ${product.name}`);
  quantity.dataset.productId = product.id;
  const remove = document.createElement('button');
  remove.className = 'remove-item';
  remove.type = 'button';
  remove.dataset.action = 'remove';
  remove.dataset.id = product.id;
  remove.textContent = 'Remover';
  controls.append(quantity, remove);
  details.append(name, unitPrice, controls);
  const lineTotal = document.createElement('strong');
  lineTotal.className = 'cart-line-total';
  lineTotal.textContent = formatCurrency(product.price * item.quantity);
  row.append(photo, details, lineTotal);
  return row;
}

async function handleCartClick(event) {
  const button = event.target.closest('button[data-action="remove"]');
  if (!button) return;
  try {
    await databaseRequest([CART_STORE], 'readwrite', (tx) => tx.objectStore(CART_STORE).delete(button.dataset.id));
    await renderCart();
    showStatus('Produto removido da lista.');
  } catch (error) {
    showStatus(`Não foi possível remover o produto: ${error.message}`);
  }
}

async function handleQuantityChange(event) {
  const input = event.target.closest('input.quantity-input');
  if (!input) return;
  try {
    const enteredQuantity = Number(input.value);
    if (!Number.isInteger(enteredQuantity) || enteredQuantity < 1) {
      throw new Error('Informe uma quantidade inteira maior que zero.');
    }
    const quantity = Math.min(Number(input.max), enteredQuantity);
    await databaseRequest([CART_STORE], 'readwrite', (tx) =>
      tx.objectStore(CART_STORE).put({ productId: input.dataset.productId, quantity })
    );
    await renderCart();
    showStatus('Quantidade atualizada.');
  } catch (error) {
    showStatus(`Não foi possível atualizar a quantidade: ${error.message}`);
  }
}

async function clearCart() {
  try {
    await databaseRequest([CART_STORE], 'readwrite', (tx) => tx.objectStore(CART_STORE).clear());
    await renderCart();
    showStatus('Lista concluída e limpa. Seus produtos continuam salvos na vitrine.');
  } catch (error) {
    showStatus(`Não foi possível concluir a lista: ${error.message}`);
  }
}

function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

function createId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((error) => {
      showStatus(`Não foi possível ativar o modo offline: ${error.message}`);
    });
  });
}
