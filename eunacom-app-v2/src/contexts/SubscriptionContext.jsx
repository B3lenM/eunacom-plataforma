import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { isHeld } from '../config/disputeHolds';
import { fetchUserProfile, fetchTests, fetchClaseProgress, fetchAppSettings, capturePaypalOrder, fetchUserBooks } from '../lib/api';
import PaymentModal from '../components/PaymentModal';
import { resolvePromo, cameViaOferta } from '../config/promo';
import { expandSkus, resolveCoupon, LIBRARY_ITEMS, LIBRARY_MIN_PLAN_MONTHS, PLAN_FREE_ITEMS } from '../config/tienda';

const COUPON_KEY = 'eunacom_coupon';
import { track } from '../lib/analytics';
import { isAndroidApp, finishPendingPlayPurchases } from '../lib/playBilling';

const SubscriptionContext = createContext();

// Compilación local: acceso completo. Definir VITE_REQUIRE_PAYMENT=1 solo si se quiere reactivar el cobro.
const LOCAL_FULL_ACCESS = import.meta.env.VITE_REQUIRE_PAYMENT !== '1';

export function useSubscription() {
  return useContext(SubscriptionContext);
}

let appOpenCounted = false; // one app open per page load (Paywall auto-open below)

export function SubscriptionProvider({ children }) {
  const { user, isAdmin, loading: authLoading, openAuthModal } = useAuth();

  // Volvió de pagar un plan sin cuenta (?guest=1): pedir que cree la cuenta con el mismo correo
  useEffect(() => {
    if (authLoading || user) return;
    const p = new URLSearchParams(window.location.search);
    if (p.get('guest') !== '1') return;
    let mail = '';
    try { mail = localStorage.getItem('eunacom_guest_email') || ''; } catch {}
    const paid = p.get('payment') === 'success' || p.get('collection_status') === 'approved' || p.get('status') === 'approved';
    if (paid) track('payment_succeeded', { gateway: 'mercadopago', guest: true });
    openAuthModal?.('register', paid || p.get('email') === '1'
      ? `¡Pago recibido! Crea tu cuenta${mail ? ` con ${mail}` : ' con el mismo correo con que pagaste'} y tu plan se activa solo.`
      : `Crea tu cuenta${mail ? ` con ${mail}` : ' con el correo con que pagaste'}: tu plan se activa apenas se confirme el pago.`, mail);
  }, [authLoading, user?.id]);

  // Android app: activate Play purchases that were paid but never confirmed (app closed mid-payment)
  useEffect(() => {
    if (user?.id && isAndroidApp()) finishPendingPlayPurchases(user.id).catch(() => {});
  }, [user?.id]);
  const isUserAdmin = typeof isAdmin === 'function' && isAdmin();

  const [isPremium, setIsPremium] = useState(() => {
    if (isUserAdmin) return true;
    if (user?.id) {
      try {
        const cached = localStorage.getItem(`eunacom_cached_is_premium_${user.id}`);
        if (cached !== null) return JSON.parse(cached);
      } catch (e) {}
    }
    return LOCAL_FULL_ACCESS;
  });

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [isFounder, setIsFounder] = useState(() => isUserAdmin || LOCAL_FULL_ACCESS);
  const [loadingPremium, setLoadingPremium] = useState(() => !isUserAdmin && !!user);
  const [freemiumMode, setFreemiumMode] = useState('strict'); // strict or usage
  const [promoSetting, setPromoSetting] = useState(null); // admin app_settings.promo (JSON)
  const [promoLoaded, setPromoLoaded] = useState(false);
  const livePromo = promoLoaded ? resolvePromo(promoSetting) : null;
  const promo = livePromo && (!livePromo.onlyOferta || cameViaOferta()) ? livePromo : null;

  // Plan y libros comprados (tienda /biblioteca)
  const [planMonths, setPlanMonths] = useState(0);
  const [books, setBooks] = useState({ skus: [], planLibrary: false, credit: { amount: 0, until: null } });
  const [booksVersion, setBooksVersion] = useState(0);
  const refreshBooks = () => setBooksVersion(v => v + 1);

  // Cupón de redes (SHORTS20): llega por ?code= / ?cupon= o se escribe en el checkout
  const [coupon, setCouponState] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = resolveCoupon(params.get('code') || params.get('cupon') || params.get('coupon'));
      if (fromUrl) { localStorage.setItem(COUPON_KEY, fromUrl.code); return fromUrl; }
      return resolveCoupon(localStorage.getItem(COUPON_KEY));
    } catch { return null; }
  });
  const setCoupon = (code) => {
    const c = resolveCoupon(code);
    setCouponState(c);
    try { c ? localStorage.setItem(COUPON_KEY, c.code) : localStorage.removeItem(COUPON_KEY); } catch {}
    return c;
  };
  
  // Freemium usage tracking
  const [usageStats, setUsageStats] = useState({
    clasesOpened: 0,
    reconstructionsCompleted: 0,
    simulationsCompleted: 0,
    customQuestionsAnswered: 0
  });

  // We keep this for testing purposes, but default it to false
  const togglePremium = () => {
    setIsPremium(prev => !prev);
  };

  // Modo 100% gratuito: nunca se abre el paywall ni se bloquea el acceso por falta de pago.
  // El acceso completo está activo por defecto (LOCAL_FULL_ACCESS).

  // Came from an offer link (/oferta) before logging in → open checkout once the user is logged in
  useEffect(() => {
    if (!user?.id) return;
    try {
      if (sessionStorage.getItem('eunacom_open_checkout')) {
        sessionStorage.removeItem('eunacom_open_checkout');
        setShowPaymentModal(true);
      }
    } catch {}
  }, [user?.id]);

  // Buyer returns from an in-app PayPal order (?paypal=return&token=ORDER_ID): capture it, then
  // hand over to the normal ?payment=success flow, which reloads the premium status.
  useEffect(() => {
    if (!user?.id) return;
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get('token');
    if (params.get('paypal') !== 'return' || !orderId) return;
    capturePaypalOrder(user.id, orderId)
      .then(() => window.location.replace('/dashboard?payment=success'))
      .catch(err => {
        console.error('PayPal capture failed:', err);
        window.location.replace('/dashboard?payment=failure');
      });
  }, [user?.id]);

  // Buyer came back from a failed or rejected checkout (Mercado Pago back_url or PayPal capture error).
  useEffect(() => {
    if (!user?.id) return;
    const p = new URLSearchParams(window.location.search);
    const status = p.get('payment') || p.get('collection_status') || p.get('status');
    if (['failure', 'rejected', 'pending', 'in_process'].includes(status)) {
      track(status === 'pending' || status === 'in_process' ? 'payment_pending' : 'payment_failed', {
        gateway: p.has('collection_id') || p.has('payment_id') ? 'mercadopago' : 'paypal',
        status,
      });
    }
  }, [user?.id]);

  useEffect(() => {
    let mounted = true;

    // If admin is active, immediately ensure premium without waiting for server response
    if (isUserAdmin) {
      setIsPremium(true);
      setIsFounder(true);
      setLoadingPremium(false);
    }

    // Always fetch global settings, regardless of user auth state
    fetchAppSettings()
      .then(settings => {
        if (mounted && settings.freemium_mode) {
          setFreemiumMode(settings.freemium_mode);
        }
        if (mounted) {
          setPromoSetting(settings.promo || null);
          setPromoLoaded(true);
        }
      })
      .catch(err => {
        console.error("Error fetching app settings:", err);
        if (mounted) setPromoLoaded(true); // fall back to the default yearly schedule
      });

    if (user) {
      if (!isUserAdmin) {
        setLoadingPremium(true);
      }

      // Detect payment redirect from Mercado Pago / PayPal
      const searchParams = new URLSearchParams(window.location.search)
      const hasPaymentSuccessParam = 
        searchParams.get('payment') === 'success' ||
        searchParams.get('collection_status') === 'approved' ||
        searchParams.get('status') === 'approved' ||
        searchParams.has('payment_id')

      if (hasPaymentSuccessParam) {
        try {
          localStorage.removeItem(`eunacom_cached_is_premium_${user.id}`)
        } catch (e) {}
      }

      const loadUserData = async (pollAttempt = 0) => {
        try {
          const [profile, tests, claseProgress] = await Promise.all([
            fetchUserProfile(user.id),
            fetchTests(user.id).catch(() => []),
            fetchClaseProgress(user.id).catch(() => [])
          ])

          if (!mounted) return

          if (profile) {
            let valid = false
            if (isUserAdmin) {
              valid = true
            } else if (profile.is_premium === 1) {
              if (profile.premium_until) {
                const expiresAt = new Date(profile.premium_until)
                if (expiresAt > new Date()) valid = true
              } else {
                valid = true
              }
            }

            // If user just paid but webhook has not finished writing to Turso yet, poll up to 3 times
            if (!valid && hasPaymentSuccessParam && pollAttempt < 3) {
              setTimeout(() => {
                if (mounted) loadUserData(pollAttempt + 1)
              }, 2000)
              return
            }

            setIsPremium(valid)
            setPlanMonths(valid ? Number(profile.plan_months || 0) : 0)
            setIsFounder(isUserAdmin || (valid && profile.plan_months === 1200))
            try {
              localStorage.setItem(`eunacom_cached_is_premium_${user.id}`, JSON.stringify(valid))
            } catch (e) {}

            // Clean up payment query params once processed
            if (hasPaymentSuccessParam && valid) {
              // external_reference is "<userId>|<plan>|<ts>" for Mercado Pago; PayPal returns ?payment=success only
              const ref = (searchParams.get('external_reference') || '').split('|')
              track('payment_succeeded', {
                gateway: searchParams.has('collection_id') || searchParams.has('payment_id') ? 'mercadopago' : 'paypal',
                plan: ref[1] || (profile.plan_months ? `${profile.plan_months}m` : null),
                payment_type: searchParams.get('payment_type') || null,
              })
              window.history.replaceState(null, '', window.location.pathname)
            }
          }

          if (tests && claseProgress) {
            const clasesOpened = claseProgress.length
            const reconstructionsCompleted = tests.filter(t => {
              const qStr = typeof t.questions === 'string' ? t.questions : JSON.stringify(t.questions || [])
              return t.mode !== 'simulation' && (t.mode === 'reconstruction' || qStr.includes('_q'))
            }).length
            const simulationsCompleted = tests.filter(t => t.mode === 'simulation').length
            let customQuestionsAnswered = 0
            const customTests = tests.filter(t => {
              const qStr = typeof t.questions === 'string' ? t.questions : JSON.stringify(t.questions || [])
              return t.mode !== 'simulation' && !qStr.includes('_q')
            })
            customTests.forEach(t => {
              try {
                const qList = typeof t.questions === 'string' ? JSON.parse(t.questions) : (t.questions || [])
                const count = t.total_questions || t.totalQuestions || (Array.isArray(qList) ? qList.length : 0)
                customQuestionsAnswered += count
              } catch (e) {
                if (t.total_questions) customQuestionsAnswered += t.total_questions
              }
            })
            setUsageStats({
              clasesOpened,
              reconstructionsCompleted,
              simulationsCompleted,
              customQuestionsAnswered
            })
          }
        } catch (err) {
          console.error("Error fetching premium status & usage:", err)
        } finally {
          if (mounted) setLoadingPremium(false)
        }
      }

      loadUserData(0)
    } else {
      setIsPremium(LOCAL_FULL_ACCESS);
      setIsFounder(LOCAL_FULL_ACCESS);
      setLoadingPremium(false);
      setUsageStats({ clasesOpened: 0, reconstructionsCompleted: 0, simulationsCompleted: 0, customQuestionsAnswered: 0 });
    }
    
    return () => { mounted = false; };
  }, [user, isUserAdmin]);

  useEffect(() => {
    if (!user?.id) { setBooks({ skus: [], planLibrary: false, credit: { amount: 0, until: null } }); return; }
    let mounted = true;
    fetchUserBooks(user.id)
      .then(data => { if (mounted && data) setBooks({ skus: data.skus || [], planLibrary: !!data.planLibrary, credit: data.credit || { amount: 0, until: null } }); })
      .catch(err => console.error('Error fetching books:', err));
    return () => { mounted = false; };
  }, [user?.id, booksVersion]);

  const effectiveIsPremium = LOCAL_FULL_ACCESS || isUserAdmin || isPremium;
  const effectiveIsFounder = LOCAL_FULL_ACCESS || isUserAdmin || isFounder;
  // Planes de 6 meses o más (y admin) traen la biblioteca completa; si no, solo lo comprado
  const libraryIncluded = LOCAL_FULL_ACCESS || isUserAdmin || books.planLibrary || (isPremium && planMonths >= LIBRARY_MIN_PLAN_MONTHS);
  const ownedBooks = libraryIncluded ? new Set(LIBRARY_ITEMS) : expandSkus(books.skus);
  // Cualquier plan activo trae la Reconstrucción Julio 2026 gratis
  // …salvo si el acceso está pausado por un reclamo de PayPal (src/config/disputeHolds.js)
  if (effectiveIsPremium) PLAN_FREE_ITEMS.forEach(i => { if (!isHeld(user?.id, i)) ownedBooks.add(i); });

  // Convenience flags for the UI
  const hasExceededClasses = !effectiveIsPremium && usageStats.clasesOpened >= 3;
  const hasExceededReconstructions = !effectiveIsPremium && usageStats.reconstructionsCompleted >= 1;
  const hasExceededSimulations = !effectiveIsPremium && usageStats.simulationsCompleted >= 1;
  const hasExceededQuestions = !effectiveIsPremium && usageStats.customQuestionsAnswered >= 20;

  return (
    <SubscriptionContext.Provider value={{ 
      isPremium: effectiveIsPremium, 
      isFounder: effectiveIsFounder, 
      isAdminUser: isUserAdmin,
      togglePremium, 
      loadingPremium: loadingPremium || authLoading,
      freemiumMode,
      usageStats,
      hasExceededClasses,
      hasExceededReconstructions,
      hasExceededSimulations,
      hasExceededQuestions,
      showPaymentModal,
      setShowPaymentModal,
      promo,
      promoSetting,
      setPromoSetting,
      planMonths: (LOCAL_FULL_ACCESS || isUserAdmin) ? 1200 : planMonths,
      libraryIncluded,
      ownedBooks,
      purchasedBookSkus: books.skus,
      upgradeCredit: books.credit,
      refreshBooks,
      coupon,
      setCoupon
    }}>
      {children}
      {/* Checkout needs a logged-in user; a pending open waits until login */}
      {!LOCAL_FULL_ACCESS && showPaymentModal && user && <PaymentModal onClose={() => setShowPaymentModal(false)} />}
    </SubscriptionContext.Provider>
  );
}
