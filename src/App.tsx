import { useState, useEffect, useLayoutEffect, useMemo, lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation, useParams } from 'react-router-dom'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { Toaster } from 'sonner'
import ConnectivityToaster from './components/ConnectivityToaster'
import Navbar from './components/Navbar'
import Hero from './components/Hero'
import DecemberDealsBanner from './components/DecemberDealsBanner'
import RouteErrorBoundary from './components/RouteErrorBoundary'
import ContinuePlanningSection from './components/ContinuePlanningSection'
import MoodSection from './components/MoodSection'
import RecommendSection from './components/RecommendSection'
import PopularLocations from './components/PopularLocations'
import ExternalReviewsSection from './components/ExternalReviewsSection'
import NewsletterSection from './components/NewsletterSection'
import LocationSearchSkeleton from './components/LocationSearchSkeleton'
import HomeSectionSkeleton from './components/HomeSectionSkeleton'
import SupportPageSkeleton from './components/support/SupportPageSkeleton'
import HistorySections from './components/HistorySections'
import PreviousSearchSections from './components/PreviousSearchSections'

import Footer from './components/Footer'
import MountOnView from './components/MountOnView'
import SEO, { buildOrganizationSchema, buildWebSiteSchema } from './components/SEO'
import { WishlistProvider } from './context/WishlistContext'
import { ContinuePlanningProvider } from './context/ContinuePlanningContext'
import { SellOutProvider } from './context/SellOutContext'
import { LocationSearchProvider, useLocationSearch } from './context/LocationSearchContext'
import { SearchInputProvider } from './context/SearchInputContext'
import { CookieConsentProvider } from './context/CookieConsentContext'
import CookieBanner from './components/consent/CookieBanner'
import CookiePreferences from './components/consent/CookiePreferences'
import GoogleOneTapPrompt from './components/GoogleOneTapPrompt'
import { subscribeToAuthState, handleGoogleCallback, getAuthReturnTo, clearAuthReturnTo } from './lib/auth'
import { consumeRegionFromUrl } from './lib/tourRegionHandoff'
import { AuthProvider } from './context/AuthContext'
import { startSessionWatchdog, stopSessionWatchdog } from './auth/sessionManager'
import { trackPageView } from './lib/analytics'
import LenisProvider from './lib/LenisProvider'
import { useScrollRestoration } from './lib/useScrollRestoration'
import { useHomepage, useHomepageByCity } from './hooks/useHomepageSections'

// Route-level code splitting
const AuthForm = lazy(() => import('./pages/AuthForm'))
const DashboardApp = lazy(() => import('./pages/dashboard/DashboardApp'))
const TourDetailPage = lazy(() => import('./pages/tour-detail/TourDetailPage'))
const AllToursPage = lazy(() => import('./pages/AllToursPage'))
const SearchResultsPage = lazy(() => import('./pages/SearchResultsPage'))
const AllStoriesPage = lazy(() => import('./pages/AllStoriesPage'))
const StoryDetailPage = lazy(() => import('./pages/StoryDetailPage'))
const AllReviewsPage = lazy(() => import('./pages/AllReviewsPage'))
const ReviewExperiencePage = lazy(() => import('./pages/ReviewExperiencePage'))
const SupplierPage = lazy(() => import('./pages/SupplierPage'))
const SupplierRegisterPage = lazy(() => import('./pages/supplier/SupplierRegisterPage'))
const ListExperiencePage = lazy(() => import('./pages/supplier/ListExperiencePage'))
const BookingPage = lazy(() => import('./pages/BookingPage'))
const BookingConfirmationPage = lazy(() => import('./pages/BookingConfirmationPage'))
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'))
const PaypalReturnPage = lazy(() => import('./pages/PaypalReturnPage'))
const CancellationChoicePage = lazy(() => import('./pages/CancellationChoicePage'))
const BookingPickupPage = lazy(() => import('./pages/BookingPickupPage'))
const DecemberDealsPage = lazy(() => import('./pages/DecemberDealsPage'))
const ComboCheckoutPage = lazy(() => import('./pages/ComboCheckoutPage'))
const ComboPaypalReturnPage = lazy(() => import('./pages/ComboPaypalReturnPage'))
const ComboConfirmationPage = lazy(() => import('./pages/ComboConfirmationPage'))

/** Canonicalise `/december-deals/` variants and rescue legacy links carrying `?combo=…`. */
function CatchAllRoute() {
  const location = useLocation()
  let decoded = location.pathname
  try {
    decoded = decodeURIComponent(location.pathname)
  } catch {
    /* keep raw path */
  }
  const normalized = (decoded.replace(/\/+/g, '/').replace(/\/+$/, '') || '/').toLowerCase()
  let target: string | null = null
  if (normalized === '/december-deals') {
    target = `/december-deals${location.search}${location.hash}`
  } else {
    const params = new URLSearchParams(location.search)
    const combo = params.get('combo')
    if (combo && combo.trim()) {
      params.set('combo', combo.trim())
      target = `/december-deals?${params.toString()}${location.hash}`
    }
  }
  if (target) return <Navigate to={target} replace />
  return <NotFoundPage />
}

/** Old flat "Edit trip" URL → the dashboard-hosted page (keeps deep links working). */
function BookingModifyRedirect() {
  const { bookingId = '' } = useParams<{ bookingId: string }>()
  return <Navigate to={`/dashboard/bookings/${encodeURIComponent(bookingId)}/modify`} replace />
}
const HelpCentrePage = lazy(() => import('./pages/HelpCentrePage'))
const ContactUsPage = lazy(() => import('./pages/ContactUsPage'))
const RefundPolicyPage = lazy(() => import('./pages/RefundPolicyPage'))
const FAQPage = lazy(() => import('./pages/FAQPage'))
const PaymentsSecurityPage = lazy(() => import('./pages/PaymentsSecurityPage'))
const AboutUsPage = lazy(() => import('./pages/AboutUsPage'))
const CareersPage = lazy(() => import('./pages/CareersPage'))
const PartnershipsPage = lazy(() => import('./pages/PartnershipsPage'))
const TermsAndConditionsPage = lazy(() => import('./pages/TermsAndConditionsPage'))
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage'))
const CookiesPolicyPage = lazy(() => import('./pages/CookiesPolicyPage'))
const SupplierTermsPage = lazy(() => import('./pages/SupplierTermsPage'))
const FoundationPage = lazy(() => import('./pages/FoundationPage'))
const PartnerApplyPage = lazy(() => import('./pages/partner/PartnerApplyPage'))
const ContentCreatorsPage = lazy(() => import('./pages/ContentCreatorsPage'))
const TravelAgentsPage = lazy(() => import('./pages/TravelAgentsPage'))
const HotelsProviderPage = lazy(() => import('./pages/HotelsProviderPage'))
const TransportPage = lazy(() => import('./pages/TransportPage'))
const TransportProviderPage = lazy(() => import('./pages/TransportProviderPage'))
const BlogPage = lazy(() => import('./pages/BlogPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

// Below-fold homepage sections (lazy loaded, mounted on scroll)
const TopRatedSection = lazy(() => import('./components/TopRatedSection'))
const SellOutSection = lazy(() => import('./components/SellOutSection'))
const LastMinuteDealsSection = lazy(() => import('./components/LastMinuteDealsSection'))
const NewExperiencesSection = lazy(() => import('./components/NewExperiencesSection'))
const TopAttractionsNearbySection = lazy(() => import('./components/TopAttractionsNearbySection'))
const TopRecommendationsSection = lazy(() => import('./components/TopRecommendationsSection'))


type PageView = 'home' | 'signin' | 'signup'

function HomePage() {
  const { currentLocation, previousLocations, hasActiveSearch } = useLocationSearch()
  const { data: homepage, isLoading } = useHomepage({ enabled: !hasActiveSearch })
  const { data: cityHomepage, isLoading: isCityLoading, isError: isCityError } = useHomepageByCity(currentLocation)

  // Use city-scoped data when a location search is active, fall back to global on error
  const data = hasActiveSearch && !isCityError ? (cityHomepage ?? homepage) : homepage
  const loading = hasActiveSearch ? isCityLoading : isLoading

  // Below-fold section chunks are imported by MountOnView when the user
  // approaches them — no idle prefetch needed (it only stole bandwidth from
  // the initial render on mobile).

  // Memoize the title formatter to avoid re-renders in section components
  // (must be above any conditional returns — Rules of Hooks)
  // Prototype behaviour: display region with "Region" suffix (e.g. "Central Region")
  const locationTitle = useMemo(() => {
    if (!hasActiveSearch || !currentLocation) return undefined
    // If it already ends with "Region", use as-is; otherwise append " Region"
    const displayRegion = /region$/i.test(currentLocation) ? currentLocation : `${currentLocation} Region`
    return (section: string) => `${section} in ${displayRegion}`
  }, [hasActiveSearch, currentLocation])
  const locationFilter = hasActiveSearch ? currentLocation ?? undefined : undefined

  // While a location search is loading, keep the real hero visible (instant
  // paint) and show the prototype's "Finding the best experiences in {loc}…"
  // loader with shimmer rows underneath.
  if (hasActiveSearch && isCityLoading) {
    return (
      <SellOutProvider tours={[]}>
        <GoogleOneTapPrompt />
        <Hero />
        <LocationSearchSkeleton location={currentLocation} />
        <Footer />
      </SellOutProvider>
    )
  }

  return (
    <SellOutProvider tours={data?.sellOut ?? []}>
      <SEO
        title={hasActiveSearch ? `Tours in ${currentLocation} | Ghana Tours & Experiences` : undefined}
        description={hasActiveSearch
          ? `Discover the best tours and experiences in ${currentLocation}, Ghana. Book cultural tours, food tours, wildlife safaris, and adventure activities. Free cancellation, best prices guaranteed.`
          : 'Discover, compare and book Ghana tours, activities and experiences from trusted local providers. Find your next adventure with Expedition-Go Tours.'
        }
        keywords={hasActiveSearch
          ? `${currentLocation} tours, things to do in ${currentLocation}, ${currentLocation} Ghana, Ghana tours, book tours in ${currentLocation}`
          : 'Ghana tours, things to do in Ghana, Ghana experiences, Accra tours, Cape Coast tours, Ghana safari, Ghana food tour, Ghana cultural tour, West Africa tours, African vacation, Ghana travel'
        }
        jsonLd={[buildOrganizationSchema(), buildWebSiteSchema()]}
      />
      <GoogleOneTapPrompt />
      <Hero />
      {!hasActiveSearch && <DecemberDealsBanner />}
      <ContinuePlanningSection />
      {/* Show history when no active search and user has previous locations */}
      {!hasActiveSearch && previousLocations.length > 0 && <HistorySections />}
      {/* Categories: "What do you want to do?" on the generic homepage,
          "Based on your search in {city}" when personalized. */}
      <MoodSection
        preloaded={data?.mood}
        isLoading={loading}
        title={locationTitle?.('Based on your search')}
      />
      <RecommendSection
        preloaded={data?.recommended}
        isLoading={loading}
        title={locationTitle?.('Recommended')}
        location={locationFilter}
        backfill={data?.recommendedBackfill}
      />
      {/* PopularLocations: hidden when personalized per spec */}
      {!hasActiveSearch && <PopularLocations preloaded={data?.destinations} />}
      {/* Below-the-fold content: off-screen sections skip style/layout/paint
          via `content-visibility: auto` (see .home-deferred in index.css). */}
      <div className="home-deferred">
        <MountOnView><Suspense fallback={<HomeSectionSkeleton />}><TopRatedSection preloaded={data?.topRated} isLoading={loading} title={locationTitle?.('Top Rated')} location={locationFilter} backfill={data?.topRatedBackfill} /></Suspense></MountOnView>
        <MountOnView><Suspense fallback={<HomeSectionSkeleton />}><SellOutSection preloaded={data?.sellOut} isLoading={loading} title={locationTitle?.('Likely To Sell Out')} location={locationFilter} backfill={data?.sellOutBackfill} /></Suspense></MountOnView>
        <MountOnView><Suspense fallback={<HomeSectionSkeleton />}><LastMinuteDealsSection preloaded={data?.offers} isLoading={loading} title={locationTitle?.('Special Offers')} location={locationFilter} /></Suspense></MountOnView>
        <MountOnView><Suspense fallback={<HomeSectionSkeleton />}><NewExperiencesSection preloaded={data?.new} isLoading={loading} title={locationTitle?.('New Experiences')} location={locationFilter} backfill={data?.newExperiencesBackfill} /></Suspense></MountOnView>
        <MountOnView><Suspense fallback={<HomeSectionSkeleton />}><TopAttractionsNearbySection preloaded={data?.attractions} title={locationTitle?.('Top Attractions Nearby')} location={locationFilter} /></Suspense></MountOnView>
        <MountOnView><ExternalReviewsSection /></MountOnView>
        <MountOnView><PreviousSearchSections /></MountOnView>
      </div>
      {/* Always rendered: no MountOnView and no `.home-deferred`
          content-visibility, so the newsletter is in the page from first
          paint and its card never pops in with a blank image. */}
      <NewsletterSection />
      {/* Bottom-of-page editorial recommendations — five rows of two, from the
          homepage's ranked slices plus full catalogue descriptions. Mounted on
          scroll so neither its chunk nor the description fetches load early. */}
      <MountOnView>
        <Suspense fallback={<HomeSectionSkeleton />}>
          <TopRecommendationsSection
            preloaded={data?.recommended}
            backfill={data?.recommendedBackfill}
            trending={data?.trending}
            topRated={data?.topRated}
            isLoading={loading}
          />
        </Suspense>
      </MountOnView>
      <Footer />
    </SellOutProvider>
  )
}

function AppContent() {
  const [currentPage, setCurrentPage] = useState<PageView>('home')
  const navigate = useNavigate()

  useEffect(() => {
    const unsub = subscribeToAuthState(() => {})
    return () => { unsub.then((fn) => fn()) }
  }, [])

  // Returning from a tour click on Travio Ghana: the tour's region rides home
  // in this page's URL fragment. LocationSearchProvider has already applied it
  // (its initial state reads the fragment, so the first paint is scoped); this
  // only strips the one-shot parameter back off the URL.
  useEffect(() => {
    consumeRegionFromUrl()
  }, [])

  // Mount the session watchdog — runs for the lifetime of the app.
  useEffect(() => {
    startSessionWatchdog()
    return () => stopSessionWatchdog()
  }, [])

  useEffect(() => {
    // Processes the Google OAuth callback (a full page-load back from Google
    // with ?accessToken=...&refreshToken=...) and then honors any pending
    // return-to. Mount-only: react-router's useNavigate() returns a new
    // function whenever the pathname changes, so listing it in the deps would
    // re-run this on every navigation and consume the pending return-to.
    (async () => {
      const processed = await handleGoogleCallback()
      const returnTo = processed ? getAuthReturnTo() : null
      if (returnTo) {
        clearAuthReturnTo()
        navigate(returnTo)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleOpenAuth = (mode: 'signin' | 'signup') => {
    navigate('/')
    setCurrentPage(mode)
  }
  const handleGoHome = () => setCurrentPage('home')
  const location = useLocation()

  // Back/Forward returns the reader to the offset they left; a forward
  // navigation still lands at the top. The hook also sets the manual
  // `history.scrollRestoration` flag, because the browser's own pre-hydration
  // jump races ours. Lenis is mounted app-wide, so the shared helper drives it
  // too — a bare window.scrollTo is dropped mid-glide.
  useScrollRestoration()
  useEffect(() => {
    trackPageView(location.pathname + location.search)
  }, [location.pathname, location.search])

  // Set body classes based on the current route so the navbar CSS can align
  // padding before lazy components load. A route may carry several
  // space-separated classes (a page marker plus a column-alignment class).
  // useLayoutEffect (not useEffect) ensures the classes are set before the
  // browser paints — no visible flash of the wrong padding.
  useLayoutEffect(() => {
    const path = location.pathname
    const classMap: [string, string][] = [
      ['/hotels', 'page-hotel'],
      ['/travel-agents', 'page-travel-agents'],
      ['/transport-providers', 'page-transport-providers'],
      // `/transport` must come after `/transport-providers`: the first prefix
      // that matches wins, and the two pages use different content columns.
      ['/transport', 'page-transport'],
      // The `page-support-*` classes set the navbar's column alignment to the
      // content width those routes use (see Navbar.css).
      ['/foundation', 'page-foundation page-support-1200'],
      ['/blog', 'page-blog page-support-1200'],
      ['/about-us', 'page-about page-support-1200'],
      ['/content-creators', 'page-content-creators page-support-1200'],
      ['/help-centre', 'page-support page-support-1180'],
      ['/contact-us', 'page-support page-support-1180'],
      ['/faq', 'page-support page-support-1180'],
      ['/careers', 'page-support page-support-1180'],
      ['/partnerships', 'page-support page-support-1200'],
      ['/supplier-terms', 'page-support page-support-1200'],
      ['/terms-and-conditions', 'page-support page-support-1200'],
      ['/privacy-policy', 'page-support page-support-1200'],
      ['/refund-policy', 'page-support page-support-1200'],
      ['/cookies-policy', 'page-support page-support-1200 page-cookies'],
      // `/stories/:slug` is a narrow centred article (no column to align the
      // chrome to), so only the listing gets the column class. The empty value
      // clears the page-* classes the previous route may have left behind.
      ['/stories/', ''],
      ['/stories', 'page-stories'],
      ['/reviews', 'page-reviews'],
      ['/tours', 'page-all-tours'],
      ['/search', 'page-search'],
      ['/booking/confirmation', 'page-confirmation'],
      // December Deals pages align navbar/footer to each page's content column.
      ['/december-deals/checkout', 'page-december-checkout'],
      ['/december-deals/paypal/return', 'page-december-checkout'],
      ['/december-deals/confirmation', 'page-december-confirmation'],
      ['/december-deals', 'page-december-deals'],
      // Partner application (`/partners/:type/apply`) — its own 1100px column.
      ['/partners/', 'page-partner-apply'],
      // Review form (`/review/:tourTitle`) — `/review/` (trailing slash) so the
      // `/reviews` listing keeps the homepage grid it is designed against.
      ['/review/', 'page-review'],
    ]
    const match = classMap.find(([prefix]) => path.startsWith(prefix))
    const classes = (match?.[1] ?? '').split(' ').filter(Boolean)

    document.body.className = document.body.className
      .replace(/page-\S+/g, '')
      .trim()
    for (const cls of classes) document.body.classList.add(cls)

    return () => {
      document.body.className = document.body.className
        .replace(/page-\S+/g, '')
        .trim()
    }
  }, [location.pathname])

  const isBookingConfirmation = location.pathname.startsWith('/booking/confirmation')
  // The confirmation receipt is a normal page (keeps the navbar + footer). The
  // checkout + pickup steps stay focused (no chrome) to reduce distraction.
  const hideNav =
    currentPage === 'signin' ||
    currentPage === 'signup' ||
    location.pathname.startsWith('/dashboard') ||
    (location.pathname.startsWith('/booking') && !isBookingConfirmation) ||
    location.pathname.endsWith('/booking') ||
    location.pathname.startsWith('/login') ||
    location.pathname.startsWith('/auth/callback')

  // /login?mode=signup opens the auth page straight on the sign-up tab
  // (used by flows like the partner application where sign-up is the primary action).
  const loginInitialMode = new URLSearchParams(location.search).get('mode') === 'signup' ? 'signup' : 'signin'

  return (
    <>
      <Toaster position="top-center" duration={2500} closeButton />
      {/* Offline/online status toasts — separate react-hot-toast stack at the
          bottom so the red/green connectivity messages never mix with the
          app's regular sonner toasts. */}
      <ConnectivityToaster />
      {!hideNav && <Navbar onOpenAuth={handleOpenAuth} />}
      {/* Route shell: keyed so each navigation mounts a fresh subtree, but NOT
          animated to opacity 0 — an interrupted fade used to leave the new
          page permanently invisible (blank white until a manual refresh). */}
      <div
        key={location.pathname.startsWith('/dashboard') ? '/dashboard' : location.pathname}
        style={{ isolation: 'isolate' }}
      >
        <RouteErrorBoundary>
        <Suspense fallback={<div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><div className="spinner" /></div>}>
        <Routes>
          <Route path="/dashboard/*" element={<DashboardApp />} />
          <Route path="/tour/:tourId" element={
            <TourDetailPage />
          } />
          {/* Canonical tour form: /tour/{id}/{slug}. The id is the identity (so a
              title change can never break an existing link) and the slug is
              decorative/readable. The single-segment route above stays for the
              links already out in the wild. */}
          <Route path="/tour/:tourId/:tourSlug" element={
            <TourDetailPage />
          } />
          <Route path="/tours" element={
            <AllToursPage />
          } />
          {/* The old dedicated view-all page: the top recommendations are now
              a section filter on All Tours, so deep links forward there. */}
          <Route
            path="/top-recommendations"
            element={<Navigate to="/tours?section=Top Recommendations" replace />}
          />
          <Route path="/search" element={
            <SearchResultsPage />
          } />
          <Route path="/help-centre" element={<Suspense fallback={<SupportPageSkeleton />}><HelpCentrePage /></Suspense>} />
          <Route path="/contact-us" element={<Suspense fallback={<SupportPageSkeleton />}><ContactUsPage /></Suspense>} />
          <Route path="/refund-policy" element={<RefundPolicyPage />} />
          <Route path="/faq" element={<Suspense fallback={<SupportPageSkeleton />}><FAQPage /></Suspense>} />
          <Route path="/payments-and-security" element={<Suspense fallback={<SupportPageSkeleton />}><PaymentsSecurityPage /></Suspense>} />
          <Route path="/about-us" element={<AboutUsPage />} />
          <Route path="/careers" element={<CareersPage />} />
          <Route path="/partnerships" element={<PartnershipsPage />} />
          <Route path="/content-creators" element={
            <ContentCreatorsPage onOpenAuth={handleOpenAuth} />
          } />
          <Route path="/travel-agents" element={
            <TravelAgentsPage />
          } />
          <Route path="/hotels" element={
            <HotelsProviderPage onOpenAuth={handleOpenAuth} />
          } />
          <Route path="/transport" element={
            <TransportPage onOpenAuth={handleOpenAuth} />
          } />
          <Route path="/transport-providers" element={
            <TransportProviderPage />
          } />
          <Route path="/partners/:type/apply" element={
            <PartnerApplyPage onOpenAuth={handleOpenAuth} />
          } />
          <Route path="/terms-and-conditions" element={<TermsAndConditionsPage />} />
          <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
          <Route path="/cookies-policy" element={<CookiesPolicyPage />} />
          <Route path="/foundation" element={<FoundationPage />} />
        <Route path="/supplier-terms" element={<SupplierTermsPage />} />
          <Route path="/review/:tourTitle" element={
            <ReviewExperiencePage />
          } />
          <Route path="/supplier/:supplierName" element={
            <SupplierPage />
          } />
          <Route path="/supplier/register" element={
            <SupplierRegisterPage onOpenAuth={handleOpenAuth} />
          } />
          <Route path="/supplier/list-experience" element={
            <ListExperiencePage />
          } />
          <Route path="/booking" element={<BookingPage />} />
          <Route path="/:tourId/booking" element={<BookingPage />} />
          <Route path="/:tourId/:tourSlug/booking" element={<BookingPage />} />
          <Route path="/booking/checkout" element={<CheckoutPage />} />
          {/* PayPal sends the browser back to exactly this path with
              ?token=<orderId>; the page captures (idempotent) and polls, and
              may be hit before or after the webhook settles the booking. */}
          <Route path="/booking/paypal/return" element={<PaypalReturnPage />} />
          <Route path="/december-deals" element={<DecemberDealsPage />} />
          <Route path="/december-deals/checkout" element={<ComboCheckoutPage />} />
          <Route path="/december-deals/paypal/return" element={<ComboPaypalReturnPage />} />
          <Route path="/december-deals/confirmation" element={<ComboConfirmationPage />} />
          <Route path="/booking/confirmation/:bookingId" element={<BookingConfirmationPage />} />
          <Route path="/booking/confirmation" element={<BookingConfirmationPage />} />
          <Route path="/booking/:bookingId/pickup" element={<BookingPickupPage />} />
          <Route path="/booking/:bookingId/modify" element={<BookingModifyRedirect />} />
          {/* Supplier-cancelled booking: choose a new date or a full refund.
              Public, token-driven (?token=…) — no auth gate beyond the token. */}
          <Route path="/cancellation-choice" element={<CancellationChoicePage />} />
          <Route path="/login" element={
            <AuthForm
              initialMode={loginInitialMode}
              onBack={() => navigate('/')}
              onAuthSuccess={() => navigate('/')}
            />
          } />
          <Route path="/auth/callback" element={
            <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div className="spinner" />
            </div>
          } />
          <Route path="/stories" element={<AllStoriesPage />} />
          <Route path="/stories/:slug" element={<StoryDetailPage />} />
          <Route path="/reviews" element={<AllReviewsPage />} />
          <Route path="/blog" element={<BlogPage />} />
          {/* Home + the state-driven auth overlay. handleOpenAuth() navigates
              to "/" and only then sets currentPage, so the signin/signup
              branch has to stay on this route rather than move to the
              catch-all. */}
          <Route path="/" element={
            <AnimatePresence mode="wait">
              {currentPage === 'signin' || currentPage === 'signup' ? (
                <motion.div
                  key="auth"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ duration: 0.25, ease: 'easeInOut' }}
                >
                  <AuthForm
                    initialMode={currentPage}
                    onBack={handleGoHome}
                    onAuthSuccess={handleGoHome}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="home"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.25, ease: 'easeInOut' }}
                >
                  <HomePage />
                </motion.div>
              )}
            </AnimatePresence>
          } />
          {/* Legacy auth URLs. The app opens the auth overlay on "/" (see
              handleOpenAuth), so /signin and /signup were dead paths: they fell
              through to the catch-all and rendered the homepage. Send them to
              the real auth route instead. */}
          <Route path="/signin" element={<Navigate to="/login" replace />} />
          <Route path="/signup" element={<Navigate to="/login?mode=signup" replace />} />
          {/* Anything else: rescue `?combo=` deep links, otherwise a real 404. */}
          <Route path="*" element={<CatchAllRoute />} />
        </Routes>
        </Suspense>
        </RouteErrorBoundary>
      </div>
    </>
  )
}

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <LenisProvider>
        <BrowserRouter>
          <CookieConsentProvider>
            <WishlistProvider>
              <AuthProvider>
                <ContinuePlanningProvider>
                  <LocationSearchProvider>
                    <SearchInputProvider>
                      <AppContent />
                      {/* Consent UI lives outside the route tree so a choice can
                          be made (or revisited) on any page, including the dashboard. */}
                      <CookieBanner />
                      <CookiePreferences />
                    </SearchInputProvider>
                  </LocationSearchProvider>
                </ContinuePlanningProvider>
              </AuthProvider>
            </WishlistProvider>
          </CookieConsentProvider>
        </BrowserRouter>
      </LenisProvider>
    </MotionConfig>
  )
}

export default App
