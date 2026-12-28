import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from './AuthContext.jsx';

const StoreContext = createContext(null);
const GUEST_CART_KEY = 'cartpilot_guest_cart';
const COMPARE_KEY = 'cartpilot_compare_ids';

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function StoreProvider({ children }) {
  const { isAuthenticated, loading: authLoading } = useAuth();

  const [cart, setCart] = useState({
    items: [],
    totals: { subtotal: 0, total: 0, mrpSubtotal: 0, productSavings: 0, couponDiscount: 0, shippingFee: 0, includedGst: 0, totalSavings: 0, issues: [] },
    compatibility: null,
    savedForLater: [],
    availableCoupons: [],
  });
  const [wishlistIds, setWishlistIds] = useState([]);
  const [compareIds, setCompareIds] = useState(() => readJson(COMPARE_KEY, []));
  const [capabilities, setCapabilities] = useState({
    llmProvider: 'deterministic',
    llmEnhanced: false,
    razorpayEnabled: false,
    whisperAvailable: false,
    demoPaymentEnabled: true,
  });

  // Global UI drawers/modals
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantContext, setAssistantContext] = useState({});
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceTarget, setVoiceTarget] = useState('mission'); // 'mission' | 'search' | 'assistant'
  const [toasts, setToasts] = useState([]);
  const [couponCode, setCouponCode] = useState('');

  const addToast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load capabilities
  useEffect(() => {
    api.get('/api/ai/capabilities').then(setCapabilities).catch(() => {});
  }, []);

  // Persist compare IDs
  useEffect(() => {
    try {
      localStorage.setItem(COMPARE_KEY, JSON.stringify(compareIds));
    } catch {
      // ignore
    }
  }, [compareIds]);

  const loadGuestCart = useCallback(
    async (overrideItems, coupon = '') => {
      const items = overrideItems ?? readJson(GUEST_CART_KEY, []);
      if (!items.length) {
        setCart({
          items: [],
          totals: { subtotal: 0, total: 0, mrpSubtotal: 0, productSavings: 0, couponDiscount: 0, shippingFee: 0, includedGst: 0, totalSavings: 0, issues: [] },
          compatibility: null,
          savedForLater: [],
          availableCoupons: [],
        });
        return;
      }
      try {
        const data = await api.post('/api/cart/quote', { items, couponCode: coupon || null });
        setCart({ ...data, savedForLater: [] });
      } catch {
        // ignore
      }
    },
    []
  );

  const refreshCart = useCallback(
    async (coupon = couponCode) => {
      if (isAuthenticated) {
        try {
          const data = await api.get(`/api/cart${coupon ? `?coupon=${encodeURIComponent(coupon)}` : ''}`);
          setCart(data);
        } catch {
          // ignore
        }
      } else {
        await loadGuestCart(undefined, coupon);
      }
    },
    [isAuthenticated, couponCode, loadGuestCart]
  );

  const refreshWishlist = useCallback(async () => {
    if (!isAuthenticated) {
      setWishlistIds([]);
      return;
    }
    try {
      const data = await api.get('/api/cart/wishlist');
      setWishlistIds(data.ids || []);
    } catch {
      setWishlistIds([]);
    }
  }, [isAuthenticated]);

  // Sync guest cart on login
  useEffect(() => {
    if (authLoading) return;
    if (isAuthenticated) {
      const guest = readJson(GUEST_CART_KEY, []);
      if (guest.length > 0) {
        api
          .post('/api/cart/merge', { items: guest })
          .then((data) => {
            setCart(data);
            localStorage.removeItem(GUEST_CART_KEY);
          })
          .catch(() => refreshCart());
      } else {
        refreshCart();
      }
      refreshWishlist();
    } else {
      loadGuestCart();
      setWishlistIds([]);
    }
  }, [isAuthenticated, authLoading, refreshCart, refreshWishlist, loadGuestCart]);

  const addToCart = async (productId, quantity = 1, label = 'Product') => {
    try {
      if (isAuthenticated) {
        const data = await api.post('/api/cart/items', { productId, quantity });
        setCart(data);
      } else {
        const current = readJson(GUEST_CART_KEY, []);
        const idx = current.findIndex((i) => i.productId === productId);
        if (idx >= 0) current[idx].quantity += quantity;
        else current.push({ productId, quantity });
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(current));
        await loadGuestCart(current, couponCode);
      }
      addToast(`Added ${label} to cart`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const bulkAddToCart = async (items, replaceExisting = false) => {
    try {
      if (isAuthenticated) {
        const data = await api.post('/api/cart/bulk-add', { items, replaceExisting });
        setCart(data);
        addToast(
          `Added ${items.length} item(s) to cart!${data.warnings?.length ? ' (Some skipped)' : ''}`,
          data.warnings?.length ? 'warning' : 'success'
        );
      } else {
        const base = replaceExisting ? [] : readJson(GUEST_CART_KEY, []);
        for (const item of items) {
          const idx = base.findIndex((i) => i.productId === item.productId);
          if (idx >= 0) base[idx].quantity = item.quantity;
          else base.push({ productId: item.productId, quantity: item.quantity });
        }
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(base));
        await loadGuestCart(base, couponCode);
        addToast(`Added ${items.length} basket item(s) to cart!`, 'success');
      }
      return true;
    } catch (err) {
      addToast(err.message, 'error');
      return false;
    }
  };

  const updateCartQty = async (productId, quantity) => {
    try {
      if (isAuthenticated) {
        const data = await api.put(`/api/cart/items/${productId}`, { quantity, couponCode });
        setCart(data);
      } else {
        let current = readJson(GUEST_CART_KEY, []);
        if (quantity <= 0) current = current.filter((i) => i.productId !== productId);
        else {
          const idx = current.findIndex((i) => i.productId === productId);
          if (idx >= 0) current[idx].quantity = quantity;
        }
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(current));
        await loadGuestCart(current, couponCode);
      }
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const removeFromCart = async (productId) => {
    try {
      if (isAuthenticated) {
        const data = await api.del(`/api/cart/items/${productId}`);
        setCart(data);
      } else {
        const current = readJson(GUEST_CART_KEY, []).filter((i) => i.productId !== productId);
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(current));
        await loadGuestCart(current, couponCode);
      }
      addToast('Removed item from cart', 'info');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const saveForLater = async (productId) => {
    if (!isAuthenticated) {
      addToast('Sign in to save items for later.', 'warning');
      return;
    }
    try {
      const data = await api.post(`/api/cart/save-for-later/${productId}`, {});
      setCart(data);
      addToast('Moved to Saved for Later', 'info');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const removeSavedForLater = async (productId) => {
    if (!isAuthenticated) return;
    try {
      const data = await api.del(`/api/cart/save-for-later/${productId}`);
      setCart(data);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const toggleWishlist = async (productId, label = 'Product') => {
    if (!isAuthenticated) {
      addToast('Please sign in to save items to your wishlist.', 'warning');
      return;
    }
    try {
      const data = await api.post('/api/cart/wishlist/toggle', { productId });
      setWishlistIds(data.ids || []);
      addToast(data.added ? `Saved ${label} to wishlist` : `Removed from wishlist`, 'info');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const toggleCompare = (productId, label = 'Product') => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) {
        addToast(`Removed ${label} from compare`, 'info');
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 4) {
        addToast('You can compare up to 4 products at once.', 'warning');
        return prev;
      }
      addToast(`Added ${label} to compare`, 'success');
      return [...prev, productId];
    });
  };

  const clearCompare = () => setCompareIds([]);

  const openAssistant = (ctx = {}) => {
    setAssistantContext((prev) => ({ ...prev, ...ctx }));
    setAssistantOpen(true);
  };

  const openVoice = (target = 'mission') => {
    setVoiceTarget(target);
    setVoiceOpen(true);
  };

  const cartCount = (cart.items || []).reduce((s, i) => s + (i.quantity || 0), 0);

  return (
    <StoreContext.Provider
      value={{
        cart,
        cartCount,
        wishlistIds,
        compareIds,
        capabilities,
        couponCode,
        setCouponCode,
        refreshCart,
        addToCart,
        bulkAddToCart,
        updateCartQty,
        removeFromCart,
        saveForLater,
        removeSavedForLater,
        toggleWishlist,
        toggleCompare,
        clearCompare,
        assistantOpen,
        setAssistantOpen,
        assistantContext,
        setAssistantContext,
        openAssistant,
        voiceOpen,
        setVoiceOpen,
        voiceTarget,
        openVoice,
        toasts,
        addToast,
        dismissToast,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
