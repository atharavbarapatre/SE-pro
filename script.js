// ============================================
// Sau Saree Studio – Main Script
// ============================================

let currentUser = null;
let allProducts = [];
let allOrders = [];
let allOrdersCache = [];
let activeCategory = 'all';
let shippingCost = 0;
let selectedPaymentMethod = 'razorpay';
let checkoutData = {};

// ============================================
// AUTH STATE LISTENER
// ============================================

firebase.auth().onAuthStateChanged(async (user) => {
    currentUser = user;
    updateNavUI();
    updateCartCount();
    updateWishlistCount();

    const path = window.location.pathname;

    if (path.includes('index.html') || path.endsWith('/') || path.endsWith('/sau-saree-studio')) {
        await renderProducts();
    }
    if (path.includes('cart.html')) {
        await renderCart();
        await updateCartSummary();
    }
    if (path.includes('wishlist.html')) {
        await renderWishlist();
    }
    if (path.includes('orders.html')) {
        await renderOrderHistory();
    }
    if (path.includes('admin.html')) {
        checkAdminAccess();
    }
});

// ============================================
// NAV UI
// ============================================

function updateNavUI() {
    const loginLink = document.getElementById('loginLink');
    const loginLinkText = document.getElementById('loginLinkText');
    if (!loginLink) return;

    if (currentUser) {
        loginLinkText && (loginLinkText.textContent = 'My Account');
        loginLink.href = 'orders.html';
    } else {
        loginLinkText && (loginLinkText.textContent = 'Login');
        loginLink.href = 'login.html';
    }
}

// Navbar scroll effect
window.addEventListener('scroll', () => {
    const nb = document.getElementById('navbar');
    if (nb) nb.classList.toggle('scrolled', window.scrollY > 20);
});

// Mobile menu
function toggleMobileMenu() {
    const links = document.getElementById('navLinks');
    const overlay = document.getElementById('mobileOverlay');
    const hamburger = document.getElementById('hamburger');
    links.classList.toggle('open');
    overlay.classList.toggle('show');
    hamburger.classList.toggle('open');
    // Admin sidebar
    const sidebar = document.getElementById('adminSidebar');
    if (sidebar) sidebar.classList.toggle('open');
}
function closeMobileMenu() {
    const links = document.getElementById('navLinks');
    const overlay = document.getElementById('mobileOverlay');
    const hamburger = document.getElementById('hamburger');
    if (links) links.classList.remove('open');
    if (overlay) overlay.classList.remove('show');
    if (hamburger) hamburger.classList.remove('open');
    const sidebar = document.getElementById('adminSidebar');
    if (sidebar) sidebar.classList.remove('open');
}

// ============================================
// TOAST
// ============================================

function showToast(message, type = 'success') {
    let toast = document.getElementById('toast');
    if (!toast) { toast = document.createElement('div'); toast.id = 'toast'; toast.className = 'toast'; document.body.appendChild(toast); }
    const icon = type === 'success' ? '✓' : type === 'error' ? '✕' : 'ℹ';
    toast.innerHTML = `<span>${icon}</span> ${message}`;
    toast.className = `toast ${type} show`;
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove('show'), 3000);
}

// ============================================
// PRODUCTS
// ============================================

async function getAllProducts() {
    try {
        const snap = await db.collection('products').orderBy('createdAt', 'desc').get();
        allProducts = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        return allProducts;
    } catch (e) {
        console.error('Error loading products:', e);
        return [];
    }
}

async function getProductById(id) {
    try {
        const doc = await db.collection('products').doc(id).get();
        return doc.exists ? { id: doc.id, ...doc.data() } : null;
    } catch (e) { return null; }
}

async function renderProducts() {
    const grid = document.getElementById('productsGrid');
    if (!grid) return;

    grid.innerHTML = `<div class="loading-spinner"><i class="fas fa-circle-notch fa-spin"></i><p>Loading collection...</p></div>`;

    const products = await getAllProducts();
    applyFiltersAndRender(products);
}

function applyFiltersAndRender(products) {
    const grid = document.getElementById('productsGrid');
    const noResults = document.getElementById('noProducts');
    if (!grid) return;

    const search = (document.getElementById('searchInput')?.value || '').toLowerCase();
    const maxPrice = parseInt(document.getElementById('priceSlider')?.value || 20000);
    const sort = document.getElementById('sortFilter')?.value || 'default';

    let filtered = products.filter(p => {
        const matchCat = activeCategory === 'all' || p.category === activeCategory;
        const matchSearch = !search || p.name?.toLowerCase().includes(search) || p.fabric?.toLowerCase().includes(search) || p.description?.toLowerCase().includes(search);
        const matchPrice = (p.price || 0) <= maxPrice;
        return matchCat && matchSearch && matchPrice;
    });

    // Sort
    if (sort === 'price-asc') filtered.sort((a, b) => a.price - b.price);
    else if (sort === 'price-desc') filtered.sort((a, b) => b.price - a.price);
    else if (sort === 'name-asc') filtered.sort((a, b) => a.name.localeCompare(b.name));

    if (filtered.length === 0) {
        grid.innerHTML = '';
        if (noResults) noResults.style.display = 'block';
        return;
    }
    if (noResults) noResults.style.display = 'none';

    const wishlist = getLocalWishlist();
    grid.innerHTML = filtered.map(p => buildProductCard(p, wishlist)).join('');
}

function buildProductCard(p, wishlist = []) {
    const isWishlisted = wishlist.includes(p.id);
    const hasDiscount = p.mrp && p.mrp > p.price;
    const discountPct = hasDiscount ? Math.round((1 - p.price / p.mrp) * 100) : 0;
    const inStock = (p.stock || 0) > 0;
    const lowStock = p.stock > 0 && p.stock <= 3;

    return `
    <div class="product-card" data-id="${p.id}">
        ${hasDiscount ? `<div class="product-badge">${discountPct}% OFF</div>` : ''}
        <div class="product-image">
            ${p.image
                ? `<img src="${p.image}" alt="${p.name}" loading="lazy" onerror="this.parentElement.innerHTML='<div class=\\'placeholder-icon\\'>🧣</div>'">`
                : `<div class="placeholder-icon">🧣</div>`}
            <div class="product-actions-overlay">
                <button class="wishlist-btn ${isWishlisted ? 'wishlisted' : ''}" onclick="toggleWishlist('${p.id}', this)" title="${isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}">
                    <i class="${isWishlisted ? 'fas' : 'far'} fa-heart"></i>
                </button>
                <button class="add-to-cart-btn" onclick="addToCart('${p.id}')" ${!inStock ? 'disabled' : ''}>
                    <i class="fas fa-shopping-bag"></i> ${inStock ? 'Add to Bag' : 'Out of Stock'}
                </button>
            </div>
        </div>
        <div class="product-info">
            <div class="product-category">${p.category || ''} Saree</div>
            <h3 title="${p.name}">${p.name}</h3>
            ${p.fabric ? `<div class="product-fabric"><i class="fas fa-tag" style="font-size:0.7rem;"></i> ${p.fabric}</div>` : ''}
            ${p.description ? `<div class="product-description">${p.description}</div>` : ''}
            <div class="product-price-row">
                <span class="product-price">₹${(p.price || 0).toLocaleString('en-IN')}</span>
                ${hasDiscount ? `<span class="product-mrp">₹${p.mrp.toLocaleString('en-IN')}</span><span class="product-discount">${discountPct}% off</span>` : ''}
            </div>
            <div class="product-stock ${lowStock ? 'low-stock' : ''}">
                ${!inStock ? '<i class="fas fa-times-circle" style="color:#c62828;"></i> Out of Stock' :
                  lowStock ? `<i class="fas fa-exclamation-circle"></i> Only ${p.stock} left!` :
                  `<i class="fas fa-check-circle" style="color:#2e7d32;"></i> In Stock`}
            </div>
        </div>
    </div>`;
}

function filterByCategory(cat, btn) {
    activeCategory = cat;
    document.querySelectorAll('.cat-pill').forEach(el => el.classList.remove('active'));
    if (btn) btn.classList.add('active');
    applyFiltersAndRender(allProducts);
}

// ============================================
// CART (Firebase)
// ============================================

async function loadUserCart() {
    if (!currentUser) return [];
    try {
        const doc = await db.collection('carts').doc(currentUser.uid).get();
        return doc.exists ? (doc.data().items || []) : [];
    } catch (e) { return []; }
}

async function saveUserCart(items) {
    if (!currentUser) return;
    try {
        await db.collection('carts').doc(currentUser.uid).set({
            items,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
    } catch (e) { console.error('Save cart error:', e); }
}

async function addToCart(productId, quantity = 1) {
    if (!currentUser) {
        showToast('Please login to add items to your bag', 'error');
        setTimeout(() => window.location.href = 'login.html', 1500);
        return;
    }

    const cart = await loadUserCart();
    const existing = cart.find(i => i.productId === productId);
    if (existing) existing.quantity += quantity;
    else cart.push({ productId, quantity });

    await saveUserCart(cart);
    updateCartCount();
    showToast('Added to your bag! 🛍️', 'success');
}

async function updateCartItemQuantity(productId, quantity) {
    let cart = await loadUserCart();
    const item = cart.find(i => i.productId === productId);
    if (!item) return;

    if (quantity <= 0) cart = cart.filter(i => i.productId !== productId);
    else item.quantity = quantity;

    await saveUserCart(cart);
    updateCartCount();
    if (window.location.pathname.includes('cart.html')) {
        await renderCart();
        await updateCartSummary();
    }
}

async function removeFromCart(productId) {
    let cart = await loadUserCart();
    cart = cart.filter(i => i.productId !== productId);
    await saveUserCart(cart);
    updateCartCount();
    if (window.location.pathname.includes('cart.html')) {
        await renderCart();
        await updateCartSummary();
    }
    showToast('Item removed from bag');
}

async function clearCart() {
    await saveUserCart([]);
    updateCartCount();
    if (window.location.pathname.includes('cart.html')) {
        await renderCart();
        await updateCartSummary();
    }
}

async function updateCartCount() {
    const els = document.querySelectorAll('#cartCount');
    if (!currentUser) { els.forEach(el => el && (el.textContent = '0')); return; }
    try {
        const cart = await loadUserCart();
        const count = cart.reduce((sum, i) => sum + i.quantity, 0);
        els.forEach(el => el && (el.textContent = count));
    } catch (e) { els.forEach(el => el && (el.textContent = '0')); }
}

async function renderCart() {
    const container = document.getElementById('cartItems');
    if (!container) return;

    if (!currentUser) {
        container.innerHTML = `
            <div class="empty-cart-msg">
                <i class="fas fa-user-lock"></i>
                <h3>Please Login</h3>
                <p>Login to view your shopping bag</p>
                <a href="login.html" class="btn-primary" style="margin-top:16px;">Login / Register</a>
            </div>`;
        return;
    }

    container.innerHTML = `<div class="loading-spinner"><i class="fas fa-circle-notch fa-spin"></i><p>Loading...</p></div>`;
    const cart = await loadUserCart();

    if (cart.length === 0) {
        container.innerHTML = `
            <div class="empty-cart-msg">
                <i class="fas fa-shopping-bag"></i>
                <h3>Your bag is empty</h3>
                <p>Add some beautiful sarees to get started</p>
                <a href="index.html#products" class="btn-primary" style="margin-top:16px;">Browse Collection</a>
            </div>`;
        const btn = document.getElementById('proceedToDeliveryBtn');
        if (btn) btn.disabled = true;
        return;
    }

    const products = await Promise.all(cart.map(i => getProductById(i.productId)));
    const cartWithProducts = cart.map((item, idx) => ({ ...item, product: products[idx] })).filter(i => i.product);

    container.innerHTML = cartWithProducts.map(item => {
        const p = item.product;
        return `
        <div class="cart-item-card">
            <div class="cart-item-img">
                ${p.image ? `<img src="${p.image}" alt="${p.name}" onerror="this.parentElement.innerHTML='<div class=\\'placeholder\\'>🧣</div>'">` : '<div class="placeholder">🧣</div>'}
            </div>
            <div class="cart-item-body">
                <div class="cart-item-top">
                    <div class="cat">${p.category} Saree</div>
                    <h4>${p.name}</h4>
                    ${p.fabric ? `<div style="font-size:0.82rem;color:var(--text-light);">${p.fabric}</div>` : ''}
                </div>
                <div class="cart-item-controls">
                    <div style="display:flex;align-items:center;gap:20px;">
                        <div class="cart-item-price">₹${(p.price * item.quantity).toLocaleString('en-IN')}</div>
                        <div class="qty-controls">
                            <button class="qty-btn" onclick="updateCartItemQuantity('${p.id}', ${item.quantity - 1})"><i class="fas fa-minus" style="font-size:0.7rem;"></i></button>
                            <span class="qty-value">${item.quantity}</span>
                            <button class="qty-btn" onclick="updateCartItemQuantity('${p.id}', ${item.quantity + 1})"><i class="fas fa-plus" style="font-size:0.7rem;"></i></button>
                        </div>
                    </div>
                    <button class="remove-btn" onclick="removeFromCart('${p.id}')"><i class="fas fa-times"></i> Remove</button>
                </div>
            </div>
        </div>`;
    }).join('');

    const btn = document.getElementById('proceedToDeliveryBtn');
    if (btn) btn.disabled = false;
}

async function updateCartSummary() {
    const cart = await loadUserCart();
    const products = allProducts.length ? allProducts : await getAllProducts();
    let subtotal = 0;

    cart.forEach(item => {
        const p = products.find(p => p.id === item.productId);
        if (p) subtotal += p.price * item.quantity;
    });

    // Step 1 summary
    const s1 = document.getElementById('summarySubtotal');
    const s1ship = document.getElementById('summaryShipping');
    const s1total = document.getElementById('summaryTotal');
    if (s1) s1.textContent = `₹${subtotal.toLocaleString('en-IN')}`;
    if (s1ship) s1ship.textContent = 'Calculated next';
    if (s1total) s1total.textContent = `₹${subtotal.toLocaleString('en-IN')}`;

    // Step 2 summary
    shippingCost = subtotal >= 999 ? 0 : 80;
    const ship = document.getElementById('shippingMethod');
    if (ship?.value === 'express') shippingCost += 149;

    updateStep2Summary(subtotal);
    updateStep3Summary(subtotal);

    checkoutData.subtotal = subtotal;
    checkoutData.cart = cart;
    checkoutData.products = products;
}

function updateStep2Summary(subtotal) {
    const s2sub = document.getElementById('summarySubtotal2');
    const s2ship = document.getElementById('summaryShipping2');
    const s2total = document.getElementById('summaryTotal2');
    if (s2sub) s2sub.textContent = `₹${(subtotal || checkoutData.subtotal || 0).toLocaleString('en-IN')}`;
    if (s2ship) s2ship.textContent = shippingCost === 0 ? 'Free' : `₹${shippingCost}`;
    if (s2total) s2total.textContent = `₹${((subtotal || checkoutData.subtotal || 0) + shippingCost).toLocaleString('en-IN')}`;
}

function updateStep3Summary(subtotal) {
    const codCharge = selectedPaymentMethod === 'cod' ? 50 : 0;
    const total = (subtotal || checkoutData.subtotal || 0) + shippingCost + codCharge;
    const s3items = document.getElementById('summaryItems3');
    const s3ship = document.getElementById('summaryShipping3');
    const s3total = document.getElementById('summaryTotal3');
    const codRow = document.getElementById('codChargeRow');
    if (s3items) s3items.textContent = `₹${(subtotal || checkoutData.subtotal || 0).toLocaleString('en-IN')}`;
    if (s3ship) s3ship.textContent = shippingCost === 0 ? 'Free' : `₹${shippingCost}`;
    if (s3total) s3total.textContent = `₹${total.toLocaleString('en-IN')}`;
    if (codRow) codRow.style.display = selectedPaymentMethod === 'cod' ? 'flex' : 'none';
}

function updateShippingCost() {
    const method = document.getElementById('shippingMethod')?.value;
    const base = checkoutData.subtotal >= 999 ? 0 : 80;
    shippingCost = method === 'express' ? base + 149 : base;
    updateStep2Summary(checkoutData.subtotal);
    updateStep3Summary(checkoutData.subtotal);
}

function selectPayment(radio) {
    selectedPaymentMethod = radio.value;
    document.querySelectorAll('.payment-option').forEach(el => el.classList.remove('active'));
    radio.closest('.payment-option').classList.add('active');
    updateStep3Summary(checkoutData.subtotal);
}

// Cart Steps
function goToStep(n) {
    document.querySelectorAll('.cart-step').forEach((el, i) => {
        el.classList.toggle('active', i === n - 1);
    });
    document.querySelectorAll('.step').forEach((el, i) => {
        el.classList.toggle('active', i === n - 1);
        el.classList.toggle('completed', i < n - 1);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function proceedToStep2() {
    if (!currentUser) { showToast('Please login to checkout', 'error'); setTimeout(() => window.location.href = 'login.html', 1500); return; }
    const cart = await loadUserCart();
    if (cart.length === 0) { showToast('Your cart is empty', 'error'); return; }

    // Pre-fill delivery form with user info
    if (currentUser.email) {
        const emailField = document.getElementById('deliveryEmail');
        if (emailField) emailField.value = currentUser.email;
    }
    try {
        const userDoc = await db.collection('users').doc(currentUser.uid).get();
        if (userDoc.exists) {
            const ud = userDoc.data();
            const nameField = document.getElementById('deliveryName');
            const phoneField = document.getElementById('deliveryPhone');
            if (nameField && ud.name) nameField.value = ud.name;
            if (phoneField && ud.phone) phoneField.value = ud.phone;
        }
    } catch (e) {}

    await updateCartSummary();
    goToStep(2);
}

function proceedToStep3() {
    const form = document.getElementById('deliveryForm');
    if (!form) return;

    const required = form.querySelectorAll('[required]');
    let valid = true;
    required.forEach(field => {
        if (!field.value.trim()) {
            field.style.borderColor = '#c62828';
            valid = false;
        } else field.style.borderColor = '';
    });
    if (!valid) { showToast('Please fill all required fields', 'error'); return; }

    // Validate PIN
    const pin = document.getElementById('deliveryPin')?.value;
    if (pin && !/^\d{6}$/.test(pin)) { showToast('Please enter a valid 6-digit PIN code', 'error'); return; }

    // Save delivery data
    checkoutData.delivery = {
        name: document.getElementById('deliveryName')?.value,
        phone: document.getElementById('deliveryPhone')?.value,
        email: document.getElementById('deliveryEmail')?.value,
        address1: document.getElementById('deliveryAddress1')?.value,
        address2: document.getElementById('deliveryAddress2')?.value || '',
        city: document.getElementById('deliveryCity')?.value,
        state: document.getElementById('deliveryState')?.value,
        pin: document.getElementById('deliveryPin')?.value,
        shipping: document.getElementById('shippingMethod')?.value,
        notes: document.getElementById('deliveryNotes')?.value || ''
    };

    // Render order review items
    renderOrderReview();
    goToStep(3);
}

function renderOrderReview() {
    const container = document.getElementById('orderReviewItems');
    if (!container || !checkoutData.cart) return;

    container.innerHTML = `<h4 style="font-size:0.95rem;margin-bottom:12px;color:var(--warm-brown);">Your Items</h4>` +
        checkoutData.cart.map(item => {
            const p = checkoutData.products?.find(pr => pr.id === item.productId);
            if (!p) return '';
            return `<div class="order-review-item">
                ${p.image ? `<img src="${p.image}" alt="${p.name}" onerror="this.src=''">` : '<div class="ri-img">🧣</div>'}
                <span>${p.name} × ${item.quantity}</span>
                <strong>₹${(p.price * item.quantity).toLocaleString('en-IN')}</strong>
            </div>`;
        }).join('');
}

async function placeOrder() {
    if (!currentUser) { showToast('Please login first', 'error'); return; }
    const btn = document.getElementById('placeOrderBtn');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Processing...'; }

    const codCharge = selectedPaymentMethod === 'cod' ? 50 : 0;
    const grandTotal = checkoutData.subtotal + shippingCost + codCharge;

    if (selectedPaymentMethod === 'razorpay') {
        initiateRazorpay(grandTotal, btn);
    } else {
        await createOrder('cod', null, grandTotal);
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-check-circle"></i> Place Order'; }
    }
}

function initiateRazorpay(amount, btn) {
    // NOTE: For production, create order on server side and get order_id from Razorpay API
    // This is a client-side implementation for demonstration
    const options = {
        key: 'YOUR_RAZORPAY_KEY_HERE', // Replace with your actual Razorpay key
        amount: amount * 100, // in paise
        currency: 'INR',
        name: 'Sau Saree Studio',
        description: 'Saree Purchase',
        image: '',
        handler: async function(response) {
            await createOrder('razorpay', response.razorpay_payment_id, amount);
            if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-check-circle"></i> Place Order'; }
        },
        prefill: {
            name: checkoutData.delivery?.name || '',
            email: checkoutData.delivery?.email || '',
            contact: checkoutData.delivery?.phone || ''
        },
        theme: { color: '#c96e5e' },
        modal: {
            ondismiss: function() {
                if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-check-circle"></i> Place Order'; }
                showToast('Payment cancelled', 'error');
            }
        }
    };

    // Check if Razorpay is loaded
    if (typeof Razorpay !== 'undefined') {
        const rzp = new Razorpay(options);
        rzp.open();
    } else {
        // Fallback: simulate for testing (remove in production)
        showToast('Razorpay not configured. Using test mode.', 'error');
        setTimeout(async () => {
            await createOrder('razorpay_test', 'TEST_' + Date.now(), amount);
            if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-check-circle"></i> Place Order'; }
        }, 1000);
    }
}

async function createOrder(paymentMethod, paymentId, total) {
    const orderId = 'SSS' + Date.now();
    const orderData = {
        orderId,
        userId: currentUser.uid,
        userEmail: currentUser.email,
        items: checkoutData.cart,
        delivery: checkoutData.delivery,
        subtotal: checkoutData.subtotal,
        shippingCost,
        total,
        paymentMethod,
        paymentId: paymentId || null,
        status: paymentMethod === 'cod' ? 'pending' : 'confirmed',
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    try {
        await db.collection('orders').add(orderData);

        // Update stock
        for (const item of checkoutData.cart) {
            const product = checkoutData.products?.find(p => p.id === item.productId);
            if (product && product.stock !== undefined) {
                await db.collection('products').doc(item.productId).update({
                    stock: firebase.firestore.FieldValue.increment(-item.quantity)
                });
            }
        }

        // Clear cart
        await clearCart();

        // Show success
        document.querySelectorAll('.cart-step').forEach(el => el.classList.remove('active'));
        const successEl = document.getElementById('orderSuccess');
        if (successEl) {
            successEl.style.display = 'block';
            document.getElementById('orderIdDisplay').innerHTML = `Your Order ID: <strong>${orderId}</strong>`;
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });

    } catch (e) {
        console.error('Order creation error:', e);
        showToast('Failed to place order. Please try again.', 'error');
    }
}

function confirmClearCart() {
    if (confirm('Clear all items from your bag?')) clearCart();
}

// ============================================
// WISHLIST (Local Storage + Firestore)
// ============================================

function getLocalWishlist() {
    try { return JSON.parse(localStorage.getItem('sss_wishlist') || '[]'); } catch { return []; }
}

function saveLocalWishlist(list) {
    try { localStorage.setItem('sss_wishlist', JSON.stringify(list)); } catch {}
}

async function toggleWishlist(productId, btn) {
    let wishlist = getLocalWishlist();
    const idx = wishlist.indexOf(productId);

    if (idx === -1) {
        wishlist.push(productId);
        if (btn) { btn.classList.add('wishlisted'); btn.innerHTML = '<i class="fas fa-heart"></i>'; }
        showToast('Added to wishlist ❤️');
    } else {
        wishlist.splice(idx, 1);
        if (btn) { btn.classList.remove('wishlisted'); btn.innerHTML = '<i class="far fa-heart"></i>'; }
        showToast('Removed from wishlist');
    }

    saveLocalWishlist(wishlist);
    updateWishlistCount();

    // Sync to Firestore if logged in
    if (currentUser) {
        try {
            await db.collection('wishlists').doc(currentUser.uid).set({ items: wishlist, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
        } catch (e) {}
    }

    // Re-render wishlist page if on it
    if (window.location.pathname.includes('wishlist.html')) {
        await renderWishlist();
    }
}

function updateWishlistCount() {
    const wishlist = getLocalWishlist();
    document.querySelectorAll('#wishlistCount').forEach(el => { if (el) el.textContent = wishlist.length; });
}

async function renderWishlist() {
    const grid = document.getElementById('wishlistGrid');
    const empty = document.getElementById('emptyWishlist');
    if (!grid) return;

    // Sync from Firestore if logged in
    if (currentUser) {
        try {
            const doc = await db.collection('wishlists').doc(currentUser.uid).get();
            if (doc.exists) { saveLocalWishlist(doc.data().items || []); }
        } catch (e) {}
    }

    const wishlist = getLocalWishlist();
    if (wishlist.length === 0) {
        grid.innerHTML = '';
        if (empty) empty.style.display = 'block';
        return;
    }
    if (empty) empty.style.display = 'none';

    grid.innerHTML = `<div class="loading-spinner"><i class="fas fa-circle-notch fa-spin"></i><p>Loading wishlist...</p></div>`;
    const products = await Promise.all(wishlist.map(id => getProductById(id)));
    const validProducts = products.filter(Boolean);

    if (validProducts.length === 0) {
        grid.innerHTML = '';
        if (empty) empty.style.display = 'block';
        return;
    }
    grid.innerHTML = validProducts.map(p => buildProductCard(p, wishlist)).join('');
}

// ============================================
// ORDERS HISTORY
// ============================================

async function renderOrderHistory() {
    const container = document.getElementById('ordersContainer');
    const empty = document.getElementById('emptyOrders');
    if (!container) return;

    if (!currentUser) {
        container.innerHTML = `<div class="empty-state"><div class="empty-icon"><i class="fas fa-user-lock"></i></div><h3>Please Login</h3><p>Login to view your order history</p><a href="login.html" class="btn-primary">Login</a></div>`;
        return;
    }

    container.innerHTML = `<div class="loading-spinner"><i class="fas fa-circle-notch fa-spin"></i><p>Loading orders...</p></div>`;

    try {
        const snap = await db.collection('orders').where('userId', '==', currentUser.uid).orderBy('createdAt', 'desc').get();
        const orders = snap.docs.map(d => ({ id: d.id, ...d.data() }));

        if (orders.length === 0) {
            container.innerHTML = '';
            if (empty) empty.style.display = 'block';
            return;
        }
        if (empty) empty.style.display = 'none';

        container.innerHTML = orders.map(order => buildOrderCard(order)).join('');
    } catch (e) {
        console.error('Orders error:', e);
        container.innerHTML = `<div class="empty-state"><div class="empty-icon"><i class="fas fa-exclamation-triangle"></i></div><h3>Error Loading Orders</h3><p>Please try again later.</p></div>`;
    }
}

function buildOrderCard(order) {
    const date = order.createdAt?.toDate ? order.createdAt.toDate().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Processing';
    const items = order.items || [];
    const statusClass = `status-${order.status || 'pending'}`;

    return `
    <div class="order-card">
        <div class="order-card-header">
            <div>
                <div class="order-id">Order: <strong>${order.orderId || order.id}</strong></div>
                <div style="font-size:0.82rem;color:var(--text-light);margin-top:3px;">${date}</div>
            </div>
            <div style="display:flex;gap:12px;align-items:center;">
                <div style="font-size:1rem;font-weight:700;color:var(--warm-brown);">₹${(order.total || 0).toLocaleString('en-IN')}</div>
                <span class="order-status ${statusClass}">${order.status || 'Pending'}</span>
            </div>
        </div>
        <div class="order-card-body">
            <div class="order-meta">
                <span><i class="fas fa-box"></i> ${items.length} item(s)</span>
                <span><i class="fas fa-credit-card"></i> ${order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online Payment'}</span>
                ${order.delivery?.city ? `<span><i class="fas fa-map-marker-alt"></i> ${order.delivery.city}, ${order.delivery.state}</span>` : ''}
            </div>
        </div>
    </div>`;
}

// ============================================
// AUTH FUNCTIONS
// ============================================

async function loginUser(email, password) {
    try {
        await auth.signInWithEmailAndPassword(email, password);
        return { success: true, message: 'Login successful! Redirecting...' };
    } catch (e) {
        return { success: false, message: getAuthErrorMessage(e.code) };
    }
}

async function registerUser(name, email, phone, password) {
    try {
        const cred = await auth.createUserWithEmailAndPassword(email, password);
        await cred.user.updateProfile({ displayName: name });
        await db.collection('users').doc(cred.user.uid).set({
            name, email, phone,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        return { success: true, message: 'Account created! Redirecting...' };
    } catch (e) {
        return { success: false, message: getAuthErrorMessage(e.code) };
    }
}

async function logoutUser() {
    try {
        await auth.signOut();
        window.location.href = 'index.html';
    } catch (e) { showToast('Logout failed', 'error'); }
}

async function forgotPassword() {
    const email = document.getElementById('loginEmail')?.value;
    if (!email) { showToast('Enter your email address first', 'error'); return; }
    try {
        await auth.sendPasswordResetEmail(email);
        showToast('Password reset email sent!', 'success');
    } catch (e) { showToast(getAuthErrorMessage(e.code), 'error'); }
}

function getAuthErrorMessage(code) {
    const messages = {
        'auth/user-not-found': 'No account found with this email.',
        'auth/wrong-password': 'Incorrect password. Please try again.',
        'auth/email-already-in-use': 'This email is already registered.',
        'auth/weak-password': 'Password must be at least 6 characters.',
        'auth/invalid-email': 'Please enter a valid email address.',
        'auth/too-many-requests': 'Too many attempts. Please try later.',
    };
    return messages[code] || 'An error occurred. Please try again.';
}

function togglePassword(fieldId, btn) {
    const field = document.getElementById(fieldId);
    if (!field) return;
    field.type = field.type === 'password' ? 'text' : 'password';
    btn.innerHTML = field.type === 'password' ? '<i class="fas fa-eye"></i>' : '<i class="fas fa-eye-slash"></i>';
}

function showTab(tab) {
    const loginF = document.getElementById('loginForm');
    const regF = document.getElementById('registerForm');
    const loginBtn = document.getElementById('loginTabBtn');
    const regBtn = document.getElementById('registerTabBtn');

    if (tab === 'login') {
        loginF?.classList.add('active');
        regF?.classList.remove('active');
        loginBtn?.classList.add('active');
        regBtn?.classList.remove('active');
    } else {
        loginF?.classList.remove('active');
        regF?.classList.add('active');
        loginBtn?.classList.remove('active');
        regBtn?.classList.add('active');
    }
}

// ============================================
// CONTACT FORM
// ============================================

async function submitInquiry(name, email, subject, message, phone = '') {
    try {
        await db.collection('inquiries').add({
            name, email, phone, subject, message,
            date: firebase.firestore.FieldValue.serverTimestamp(),
            status: 'new'
        });
        showToast('Message sent successfully! We\'ll get back to you soon. ✓', 'success');
        const statusDiv = document.getElementById('contactMessageStatus');
        if (statusDiv) {
            statusDiv.className = 'form-message success';
            statusDiv.textContent = '✓ Your message has been sent successfully! We will contact you within 24 hours.';
        }
        return true;
    } catch (e) {
        showToast('Failed to send message. Please try again.', 'error');
        return false;
    }
}

// ============================================
// ADMIN FUNCTIONS
// ============================================

async function isAdmin() {
    return currentUser && currentUser.email === ADMIN_EMAIL;
}

async function checkAdminAccess() {
    const authGate = document.getElementById('adminAuthGate');
    const content = document.getElementById('adminContent');

    if (!currentUser) {
        if (authGate) authGate.style.display = 'flex';
        if (content) content.style.display = 'none';
        return;
    }

    const admin = await isAdmin();
    if (!admin) {
        if (authGate) {
            authGate.style.display = 'flex';
            authGate.innerHTML = `<div class="auth-gate-content"><span class="logo-icon big">⚠️</span><h2>Access Denied</h2><p>This area is restricted to administrators only.</p><a href="index.html" class="btn-primary">Go to Store</a></div>`;
        }
        if (content) content.style.display = 'none';
        return;
    }

    if (authGate) authGate.style.display = 'none';
    if (content) content.style.display = 'block';

    const emailEl = document.getElementById('adminUserEmail');
    if (emailEl) emailEl.textContent = currentUser.email;

    loadAdminDashboard();
}

async function loadAdminDashboard() {
    await Promise.all([
        loadDashboardStats(),
        renderAdminProducts(),
        renderAdminOrders(),
        renderAdminCustomers(),
        renderAdminInquiries()
    ]);
}

async function loadDashboardStats() {
    try {
        const [ordersSnap, productsSnap, usersSnap] = await Promise.all([
            db.collection('orders').get(),
            db.collection('products').get(),
            db.collection('users').get()
        ]);

        const orders = ordersSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        allOrdersCache = orders;

        const revenue = orders.reduce((sum, o) => sum + (o.total || 0), 0);
        setEl('dashTotalOrders', orders.length);
        setEl('dashRevenue', `₹${revenue.toLocaleString('en-IN')}`);
        setEl('dashProducts', productsSnap.size);
        setEl('dashCustomers', usersSnap.size);

        // Recent orders
        const recentEl = document.getElementById('recentOrdersList');
        if (recentEl) {
            const recent = orders.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)).slice(0, 5);
            recentEl.innerHTML = recent.map(o => `
                <div class="dash-list-item">
                    <div>
                        <div class="title">${o.orderId || o.id}</div>
                        <div class="sub">${o.userEmail || '–'}</div>
                    </div>
                    <div style="text-align:right;">
                        <div style="font-weight:600;color:var(--warm-brown);">₹${(o.total || 0).toLocaleString('en-IN')}</div>
                        <span class="order-status status-${o.status || 'pending'}">${o.status || 'pending'}</span>
                    </div>
                </div>`).join('') || '<div style="padding:16px;color:#999;">No orders yet</div>';
        }

        // Low stock
        const prods = productsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const lowStock = prods.filter(p => p.stock <= 3).sort((a, b) => a.stock - b.stock);
        const lowStockEl = document.getElementById('lowStockList');
        if (lowStockEl) {
            lowStockEl.innerHTML = lowStock.length ? lowStock.map(p => `
                <div class="dash-list-item">
                    <div class="title">${p.name}</div>
                    <div class="dash-low-stock">${p.stock === 0 ? 'Out of Stock' : `${p.stock} left`}</div>
                </div>`).join('') : '<div style="padding:16px;color:#2e7d32;">✓ All products well stocked</div>';
        }
    } catch (e) { console.error('Dashboard stats error:', e); }
}

function setEl(id, val) { const el = document.getElementById(id); if (el) el.textContent = val; }

async function renderAdminProducts() {
    const container = document.getElementById('adminProductsTable');
    if (!container) return;

    try {
        const snap = await db.collection('products').orderBy('createdAt', 'desc').get();
        const products = snap.docs.map(d => ({ id: d.id, ...d.data() }));

        setEl('productCount', products.length);
        window._adminProducts = products;

        container.innerHTML = `
        <table class="admin-table">
            <thead>
                <tr>
                    <th>Image</th>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                ${products.map(p => `
                <tr>
                    <td>${p.image ? `<img class="product-thumb" src="${p.image}" alt="${p.name}" onerror="this.src=''">` : '🧣'}</td>
                    <td>
                        <div style="font-weight:600;">${p.name}</div>
                        <div style="font-size:0.78rem;color:#999;">${p.fabric || ''}</div>
                    </td>
                    <td>${p.category}</td>
                    <td>₹${(p.price || 0).toLocaleString('en-IN')}</td>
                    <td>
                        <span style="font-weight:600;color:${p.stock === 0 ? '#c62828' : p.stock <= 3 ? '#e65100' : '#2e7d32'};">
                            ${p.stock === 0 ? 'Out of Stock' : p.stock}
                        </span>
                    </td>
                    <td>
                        <div class="table-actions">
                            <button class="btn-edit" onclick="openEditModal('${p.id}')"><i class="fas fa-edit"></i> Edit</button>
                            <button class="btn-delete" onclick="deleteProduct('${p.id}')"><i class="fas fa-trash"></i> Delete</button>
                        </div>
                    </td>
                </tr>`).join('')}
            </tbody>
        </table>`;
    } catch (e) { console.error('Products error:', e); }
}

function filterAdminProducts() {
    const q = document.getElementById('adminProductSearch')?.value.toLowerCase() || '';
    const products = window._adminProducts || [];
    const rows = document.querySelectorAll('.admin-table tbody tr');
    rows.forEach((row, i) => {
        const p = products[i];
        if (!p) return;
        const match = !q || p.name?.toLowerCase().includes(q) || p.category?.toLowerCase().includes(q) || p.fabric?.toLowerCase().includes(q);
        row.style.display = match ? '' : 'none';
    });
}

async function addProduct(product) {
    if (!await isAdmin()) { showToast('Admin only', 'error'); return false; }
    try {
        await db.collection('products').add({ ...product, createdAt: firebase.firestore.FieldValue.serverTimestamp() });
        showToast('Product added successfully!', 'success');
        return true;
    } catch (e) { showToast('Error adding product', 'error'); return false; }
}

async function deleteProduct(id) {
    if (!await isAdmin()) { showToast('Admin only', 'error'); return; }
    if (!confirm('Are you sure you want to delete this product?')) return;
    try {
        await db.collection('products').doc(id).delete();
        showToast('Product deleted', 'success');
        renderAdminProducts();
        loadDashboardStats();
    } catch (e) { showToast('Error deleting product', 'error'); }
}

async function openEditModal(id) {
    const products = window._adminProducts || [];
    const product = products.find(p => p.id === id);
    if (!product) return;

    document.getElementById('editProductId').value = id;
    document.getElementById('editProductName').value = product.name || '';
    document.getElementById('editProductCategory').value = product.category || 'Silk';
    document.getElementById('editProductPrice').value = product.price || '';
    document.getElementById('editProductStock').value = product.stock || '';
    document.getElementById('editProductDescription').value = product.description || '';
    document.getElementById('editProductFabric').value = product.fabric || '';
    document.getElementById('editProductImage').value = product.image || '';

    document.getElementById('editProductModal').style.display = 'flex';
}

function closeEditModal(event) {
    if (!event || event.target === document.getElementById('editProductModal')) {
        document.getElementById('editProductModal').style.display = 'none';
    }
}

async function updateProduct(id, data) {
    if (!await isAdmin()) return;
    try {
        await db.collection('products').doc(id).update(data);
        showToast('Product updated!', 'success');
    } catch (e) { showToast('Error updating product', 'error'); }
}

// Admin Orders
async function renderAdminOrders() {
    const container = document.getElementById('adminOrdersList');
    if (!container) return;

    try {
        const snap = await db.collection('orders').orderBy('createdAt', 'desc').get();
        allOrders = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setEl('ordersCount', allOrders.length);
        displayOrders(allOrders);
    } catch (e) { console.error('Orders error:', e); }
}

function filterOrders() {
    const status = document.getElementById('orderStatusFilter')?.value || 'all';
    const filtered = status === 'all' ? allOrders : allOrders.filter(o => o.status === status);
    displayOrders(filtered);
}

function displayOrders(orders) {
    const container = document.getElementById('adminOrdersList');
    if (!container) return;

    if (orders.length === 0) { container.innerHTML = '<div style="padding:32px;text-align:center;color:#999;">No orders found</div>'; return; }

    container.innerHTML = `
    <table class="admin-table">
        <thead>
            <tr>
                <th>Order ID</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Total</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Date</th>
                <th>Actions</th>
            </tr>
        </thead>
        <tbody>
            ${orders.map(o => {
                const date = o.createdAt?.toDate ? o.createdAt.toDate().toLocaleDateString('en-IN') : '–';
                return `<tr>
                    <td><strong>${o.orderId || o.id.slice(0, 8)}</strong></td>
                    <td>
                        <div>${o.delivery?.name || o.userEmail?.split('@')[0] || '–'}</div>
                        <div style="font-size:0.78rem;color:#999;">${o.userEmail || ''}</div>
                    </td>
                    <td>${(o.items || []).length} items</td>
                    <td><strong>₹${(o.total || 0).toLocaleString('en-IN')}</strong></td>
                    <td>${o.paymentMethod === 'cod' ? 'COD' : 'Online'}</td>
                    <td><span class="order-status status-${o.status || 'pending'}">${o.status || 'Pending'}</span></td>
                    <td>${date}</td>
                    <td>
                        <button class="btn-view" onclick="openOrderModal('${o.id}')"><i class="fas fa-eye"></i> View</button>
                    </td>
                </tr>`;
            }).join('')}
        </tbody>
    </table>`;
}

async function openOrderModal(orderId) {
    const order = allOrders.find(o => o.id === orderId);
    if (!order) return;

    const content = document.getElementById('orderDetailContent');
    const date = order.createdAt?.toDate ? order.createdAt.toDate().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '–';

    content.innerHTML = `
    <div class="order-detail-section">
        <h4>Order Information</h4>
        <div class="order-detail-grid">
            <div class="order-detail-item"><label>Order ID</label><strong>${order.orderId || order.id}</strong></div>
            <div class="order-detail-item"><label>Date</label>${date}</div>
            <div class="order-detail-item"><label>Total</label><strong>₹${(order.total || 0).toLocaleString('en-IN')}</strong></div>
            <div class="order-detail-item"><label>Payment</label>${order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online'} ${order.paymentId ? `(${order.paymentId})` : ''}</div>
        </div>
    </div>
    ${order.delivery ? `
    <div class="order-detail-section">
        <h4>Delivery Details</h4>
        <div class="order-detail-grid">
            <div class="order-detail-item"><label>Name</label>${order.delivery.name}</div>
            <div class="order-detail-item"><label>Phone</label>${order.delivery.phone}</div>
            <div class="order-detail-item"><label>Email</label>${order.delivery.email}</div>
            <div class="order-detail-item"><label>Address</label>${order.delivery.address1}, ${order.delivery.address2 || ''} ${order.delivery.city}, ${order.delivery.state} - ${order.delivery.pin}</div>
            <div class="order-detail-item"><label>Shipping</label>${order.delivery.shipping || 'Standard'}</div>
        </div>
    </div>` : ''}
    <div class="order-detail-section">
        <h4>Update Order Status</h4>
        <div class="status-select-row">
            <select id="orderStatusUpdate">
                ${['pending','confirmed','processing','shipped','delivered','cancelled'].map(s =>
                    `<option value="${s}" ${order.status === s ? 'selected' : ''}>${s.charAt(0).toUpperCase() + s.slice(1)}</option>`
                ).join('')}
            </select>
            <button class="btn-primary" onclick="updateOrderStatus('${order.id}')">Update Status</button>
        </div>
    </div>`;

    document.getElementById('orderDetailModal').style.display = 'flex';
}

function closeOrderModal(event) {
    if (!event || event.target === document.getElementById('orderDetailModal')) {
        document.getElementById('orderDetailModal').style.display = 'none';
    }
}

async function updateOrderStatus(orderId) {
    const status = document.getElementById('orderStatusUpdate')?.value;
    if (!status) return;
    try {
        await db.collection('orders').doc(orderId).update({ status, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
        showToast(`Order status updated to ${status}`, 'success');
        const order = allOrders.find(o => o.id === orderId);
        if (order) order.status = status;
        displayOrders(allOrders);
        closeOrderModal();
    } catch (e) { showToast('Error updating status', 'error'); }
}

// Admin Customers
async function renderAdminCustomers() {
    const container = document.getElementById('adminCustomersList');
    if (!container) return;
    try {
        const snap = await db.collection('users').orderBy('createdAt', 'desc').get();
        const users = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setEl('customersCount', users.length);

        container.innerHTML = `
        <table class="admin-table">
            <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th></tr></thead>
            <tbody>
                ${users.map(u => {
                    const date = u.createdAt?.toDate ? u.createdAt.toDate().toLocaleDateString('en-IN') : '–';
                    return `<tr>
                        <td><strong>${u.name || '–'}</strong></td>
                        <td>${u.email || '–'}</td>
                        <td>${u.phone || '–'}</td>
                        <td>${date}</td>
                    </tr>`;
                }).join('')}
            </tbody>
        </table>`;
    } catch (e) { console.error('Customers error:', e); }
}

// Admin Inquiries
async function renderAdminInquiries() {
    const container = document.getElementById('inquiriesList');
    if (!container) return;
    try {
        const snap = await db.collection('inquiries').orderBy('date', 'desc').get();
        const inquiries = snap.docs.map(d => ({ id: d.id, ...d.data() }));

        if (inquiries.length === 0) { container.innerHTML = '<div style="padding:32px;text-align:center;color:#999;">No inquiries yet</div>'; return; }

        container.innerHTML = `
        <table class="admin-table">
            <thead><tr><th>Name</th><th>Email</th><th>Subject</th><th>Date</th><th>Status</th></tr></thead>
            <tbody>
                ${inquiries.map(i => {
                    const date = i.date?.toDate ? i.date.toDate().toLocaleDateString('en-IN') : '–';
                    return `<tr>
                        <td><strong>${i.name || '–'}</strong><div style="font-size:0.78rem;color:#999;">${i.phone || ''}</div></td>
                        <td>${i.email || '–'}</td>
                        <td>
                            <div>${i.subject || '–'}</div>
                            <div style="font-size:0.78rem;color:#999;margin-top:4px;">${(i.message || '').slice(0, 80)}${(i.message || '').length > 80 ? '...' : ''}</div>
                        </td>
                        <td>${date}</td>
                        <td><span class="order-status" style="background:#e3f2fd;color:#1565c0;">${i.status || 'new'}</span></td>
                    </tr>`;
                }).join('')}
            </tbody>
        </table>`;
    } catch (e) { console.error('Inquiries error:', e); }
}

function showAdminTab(tab, btn) {
    document.querySelectorAll('.admin-tab').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.admin-nav-item').forEach(el => el.classList.remove('active'));

    const el = document.getElementById(`${tab}Tab`);
    if (el) el.classList.add('active');
    if (btn) btn.classList.add('active');

    const titles = { dashboard: 'Dashboard', products: 'Products', orders: 'Orders', customers: 'Customers', inquiries: 'Inquiries' };
    setEl('adminPageTitle', titles[tab] || tab);

    closeMobileMenu();
}

// ============================================
// EVENT LISTENERS
// ============================================

document.addEventListener('DOMContentLoaded', () => {
    updateWishlistCount();

    // Search & filters
    const searchInput = document.getElementById('searchInput');
    const priceSlider = document.getElementById('priceSlider');
    const sortFilter = document.getElementById('sortFilter');

    if (searchInput) searchInput.addEventListener('input', () => applyFiltersAndRender(allProducts));
    if (priceSlider) {
        priceSlider.addEventListener('input', (e) => {
            const el = document.getElementById('maxPrice');
            if (el) el.textContent = parseInt(e.target.value).toLocaleString('en-IN');
            applyFiltersAndRender(allProducts);
        });
    }
    if (sortFilter) sortFilter.addEventListener('change', () => applyFiltersAndRender(allProducts));

    // Login form
    const loginForm = document.getElementById('loginUserForm');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = loginForm.querySelector('button[type="submit"]');
            btn.disabled = true; btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Signing in...';

            const result = await loginUser(document.getElementById('loginEmail').value, document.getElementById('loginPassword').value);
            const msgDiv = document.getElementById('loginMessage');
            msgDiv.className = `form-message ${result.success ? 'success' : 'error'}`;
            msgDiv.textContent = result.message;

            if (result.success) {
                setTimeout(() => { window.location.href = document.referrer.includes('sausaree') ? document.referrer : 'index.html'; }, 800);
            } else {
                btn.disabled = false; btn.innerHTML = '<span>Sign In</span><i class="fas fa-arrow-right"></i>';
            }
        });
    }

    // Register form
    const registerForm = document.getElementById('registerUserForm');
    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = registerForm.querySelector('button[type="submit"]');
            btn.disabled = true; btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Creating account...';

            const result = await registerUser(
                document.getElementById('regName').value,
                document.getElementById('regEmail').value,
                document.getElementById('regPhone').value,
                document.getElementById('regPassword').value
            );
            const msgDiv = document.getElementById('registerMessage');
            msgDiv.className = `form-message ${result.success ? 'success' : 'error'}`;
            msgDiv.textContent = result.message;

            if (result.success) {
                setTimeout(() => window.location.href = 'index.html', 800);
            } else {
                btn.disabled = false; btn.innerHTML = '<span>Create Account</span><i class="fas fa-arrow-right"></i>';
            }
        });
    }

    // Contact form
    const contactForm = document.getElementById('contactForm');
    if (contactForm) {
        contactForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = contactForm.querySelector('button[type="submit"]');
            btn.disabled = true; btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Sending...';

            await submitInquiry(
                document.getElementById('contactName').value,
                document.getElementById('contactEmail').value,
                document.getElementById('contactSubject').value,
                document.getElementById('contactMessage').value,
                document.getElementById('contactPhone')?.value || ''
            );
            contactForm.reset();
            btn.disabled = false; btn.innerHTML = 'Send Message <i class="fas fa-paper-plane"></i>';
        });
    }

    // Add product form
    const addProductForm = document.getElementById('addProductForm');
    if (addProductForm) {
        addProductForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = addProductForm.querySelector('button[type="submit"]');
            btn.disabled = true; btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Adding...';

            const mrp = document.getElementById('productMRP')?.value;
            const product = {
                name: document.getElementById('productName').value,
                category: document.getElementById('productCategory').value,
                price: parseInt(document.getElementById('productPrice').value),
                stock: parseInt(document.getElementById('productStock').value),
                description: document.getElementById('productDescription').value,
                fabric: document.getElementById('productFabric').value,
                occasion: document.getElementById('productOccasion')?.value || '',
                image: document.getElementById('productImage').value || '',
                mrp: mrp ? parseInt(mrp) : null
            };

            const success = await addProduct(product);
            if (success) {
                addProductForm.reset();
                await renderAdminProducts();
                await loadDashboardStats();
            }
            btn.disabled = false; btn.innerHTML = '<i class="fas fa-plus"></i> Add Product';
        });
    }

    // Edit product form
    const editForm = document.getElementById('editProductForm');
    if (editForm) {
        editForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('editProductId').value;
            const updated = {
                name: document.getElementById('editProductName').value,
                category: document.getElementById('editProductCategory').value,
                price: parseInt(document.getElementById('editProductPrice').value),
                stock: parseInt(document.getElementById('editProductStock').value),
                description: document.getElementById('editProductDescription').value,
                fabric: document.getElementById('editProductFabric').value,
                image: document.getElementById('editProductImage').value
            };
            await updateProduct(id, updated);
            await renderAdminProducts();
            closeEditModal();
        });
    }
});

// Make global
window.addToCart = addToCart;
window.updateCartItemQuantity = updateCartItemQuantity;
window.removeFromCart = removeFromCart;
window.clearCart = clearCart;
window.confirmClearCart = confirmClearCart;
window.toggleWishlist = toggleWishlist;
window.deleteProduct = deleteProduct;
window.openEditModal = openEditModal;
window.closeEditModal = closeEditModal;
window.openOrderModal = openOrderModal;
window.closeOrderModal = closeOrderModal;
window.updateOrderStatus = updateOrderStatus;
window.showAdminTab = showAdminTab;
window.logoutUser = logoutUser;
window.showTab = showTab;
window.togglePassword = togglePassword;
window.forgotPassword = forgotPassword;
window.filterByCategory = filterByCategory;
window.proceedToStep2 = proceedToStep2;
window.proceedToStep3 = proceedToStep3;
window.goToStep = goToStep;
window.placeOrder = placeOrder;
window.selectPayment = selectPayment;
window.updateShippingCost = updateShippingCost;
window.filterAdminProducts = filterAdminProducts;
window.filterOrders = filterOrders;
window.toggleMobileMenu = toggleMobileMenu;
window.closeMobileMenu = closeMobileMenu;
