import { useMemo } from 'react'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchWithAuth } from '../lib/api'
import {
  mapRawTourToListing,
  mapSpecialOffers,
  type SpecialOfferData,
  type TourCardData,
} from './useExpeditionTours'
import {
  DEFAULT_DECEMBER_DEALS_CONFIG,
  normalizeDecemberDealsConfig,
  type ComboTier,
  type DecemberDealsConfig,
} from '../lib/decemberDeals'

export type DealTourCard = TourCardData & { specialOffers?: SpecialOfferData[] }

async function readJson<T>(res: Response, fallbackMessage: string): Promise<T> {
  const payload = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((payload as { message?: string }).message || `${fallbackMessage} (${res.status})`)
  return ((payload as { data?: T }).data ?? payload) as T
}

// ─── Campaign config ─────────────────────────────────────────────────────────

async function fetchDealsConfig(): Promise<DecemberDealsConfig> {
  const res = await fetchWithAuth('/travioghana/deals/december')
  const data = await readJson<unknown>(res, 'Request failed')
  return normalizeDecemberDealsConfig(data)
}

export function useDecemberDealsConfig() {
  const query = useQuery({
    queryKey: ['december-deals', 'config'],
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: fetchDealsConfig,
  })
  return {
    config: query.data ?? DEFAULT_DECEMBER_DEALS_CONFIG,
    isFallback: !query.data,
    isLoading: query.isLoading,
  }
}

// ─── Tour cards ──────────────────────────────────────────────────────────────

async function fetchDealTourCard(id: string): Promise<DealTourCard> {
  const res = await fetchWithAuth(`/tours/${encodeURIComponent(id)}`)
  const payload = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(payload.message || `Request failed (${res.status})`)
  const raw = payload.data?.tour ?? payload.tour ?? payload
  return {
    ...mapRawTourToListing(raw),
    specialOffers: mapSpecialOffers(raw),
  }
}

export function dealTourCardQueryOptions(id: string) {
  return {
    queryKey: ['december-deals', 'tour-summary', id] as const,
    enabled: !!id,
    staleTime: 60_000,
    retry: 1,
    queryFn: () => fetchDealTourCard(id),
  }
}

export function useDealTourCards(ids: string[]) {
  const queries = useQueries({
    queries: ids.map((id) => dealTourCardQueryOptions(id)),
  })
  const tours = useMemo(() => {
    const byId = new Map<string, DealTourCard>()
    queries.forEach((query, index) => {
      if (query.data) byId.set(ids[index], query.data as DealTourCard)
    })
    return ids.map((id) => byId.get(id)).filter((tour): tour is DealTourCard => Boolean(tour))
  }, [ids, queries])
  return {
    tours,
    isLoading: queries.some((query) => query.isLoading),
  }
}

export function useDealTourCard(id: string | null | undefined) {
  const query = useQuery({
    ...dealTourCardQueryOptions(id || ''),
    enabled: !!id,
  })
  return {
    card: (query.data as DealTourCard | undefined) ?? null,
    isLoading: query.isLoading,
  }
}

/** Full raw catalogue (with active special offers) used by the extra/super-tour pickers. */
async function fetchDealCatalogue(): Promise<DealTourCard[]> {
  const res = await fetchWithAuth('/tours?limit=500&page=1')
  const payload = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(payload.message || `Request failed (${res.status})`)
  const rows: any[] = payload.data?.tours ?? payload.tours ?? []
  return rows.map((row) => {
    const raw = row.tour ?? row
    return {
      ...mapRawTourToListing(raw),
      specialOffers: mapSpecialOffers(raw),
    }
  })
}

export function useDealCatalogue(enabled = true) {
  return useQuery({
    queryKey: ['december-deals', 'catalogue'],
    enabled,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: fetchDealCatalogue,
  })
}

// ─── Combo pricing & checkout ───────────────────────────────────────────────

export interface ComboQuoteInputItem {
  tourId: string
  travelDate: string
  optionId?: string
  travelers: Record<string, number>
}

export interface ComboQuoteItem {
  tourId: string
  title: string
  slug: string
  coverPhoto: string | null
  location: string | null
  travelDate: string
  selectedTime: string | null
  optionId: string | null
  optionTitle: string | null
  travelers: Record<string, number>
  requiresPickup: boolean
  pricing: {
    currency: string
    subtotal: number
    saleDiscount: number
    discount: number
    afterOffer: number
    comboDiscount: number
    total: number
    appliedOffer?: {
      id?: string
      name?: string
      offerType?: string
      discountType?: string
      discountPercentage?: number | null
      fixedDiscountValue?: number | null
      promoCode?: string | null
    } | null
  }
}

export interface ComboQuote {
  tier: ComboTier
  items: ComboQuoteItem[]
  totals: {
    currency: string
    subtotal: number
    saleDiscount: number
    discount: number
    comboDiscount: number
    total: number
  }
}

export function useComboQuote(items: ComboQuoteInputItem[], enabled: boolean) {
  const serialized = useMemo(() => JSON.stringify(items), [items])
  return useQuery({
    queryKey: ['december-deals', 'combo-quote', serialized],
    enabled,
    staleTime: 15_000,
    retry: 0,
    queryFn: async (): Promise<ComboQuote> => {
      const res = await fetchWithAuth('/travioghana/checkout/combo/calculate', {
        method: 'POST',
        body: JSON.stringify({ items }),
      })
      return readJson<ComboQuote>(res, 'Could not price this combo')
    },
  })
}

export interface ComboConfirmItem {
  tourId: string
  travelDate: string
  optionId?: string
  travelers: Record<string, unknown>
}

export interface ComboConfirmInput {
  items: ComboConfirmItem[]
  pickup?:
    | { pickupLater: true }
    | {
        address: { name: string; address: string; lat: number; lng: number }
        skipValidation?: boolean
      }
  paymentProvider: 'stripe' | 'paypal'
  leadTraveler: { name: string; email: string; phone: string }
  specialRequests: string
}

export interface ComboConfirmResult {
  payment?: {
    provider?: 'stripe' | 'paypal'
    guestToken?: string
    groupId?: string
    approvalUrl?: string
    paypalOrderId?: string
  }
}

export function useConfirmCombo() {
  return useMutation({
    mutationFn: async (input: ComboConfirmInput): Promise<ComboConfirmResult> => {
      const res = await fetchWithAuth('/travioghana/checkout/combo/confirm', {
        method: 'POST',
        body: JSON.stringify(input),
      })
      return readJson<ComboConfirmResult>(res, 'Could not start payment')
    },
  })
}

/**
 * Lazy mutation only — never call this on mount. The combo payment page passes
 * it to CheckoutElements, which invokes it only after the traveller submits
 * the payment form and the Stripe Payment Element is complete.
 */
export function useComboPaymentIntent() {
  return useMutation({
    mutationFn: async (groupId: string): Promise<{ clientSecret: string; customerSessionClientSecret?: string }> => {
      const res = await fetchWithAuth(
        `/travioghana/checkout/combo/${encodeURIComponent(groupId)}/payment-intent`,
        { method: 'POST', body: JSON.stringify({}) },
      )
      return readJson(res, 'Could not start payment')
    },
  })
}

export interface ComboGroupItem {
  tourId: string
  title: string
  coverPhoto?: string | null
  travelDate: string
  travelers: Record<string, number>
  pricing: {
    currency?: string
    total: number
    comboDiscount: number
  }
}

export interface ComboGroupBooking {
  id: string
  title: string
  travelDate: string
  travelers: Record<string, number>
  bookingNumber: string
  total: number
  status: string
}

export interface ComboGroup {
  status: 'HOLDING' | 'PAID' | 'EXPIRED' | 'REFUNDED' | string
  expiresAt: string
  paymentProvider?: 'STRIPE' | 'PAYPAL' | string
  payment?: {
    provider?: 'stripe' | 'paypal'
    paypalOrderId?: string | null
    approvalUrl?: string | null
  } | null
  tier?: 'COMBO' | 'SPECIAL' | 'SUPER_SALE' | string
  items: ComboGroupItem[]
  pricing: {
    total: number
    subtotal?: number
    saleDiscount?: number
    comboDiscount?: number
    currency?: string
  }
  leadTraveler?: { name?: string | null; email?: string | null; phone?: string | null }
  pickup?: {
    pickupLater?: boolean
    address?: { name?: string | null; address?: string | null } | null
  } | null
  bookings: ComboGroupBooking[]
  currency?: string
  savePaymentMethod?: boolean
}

export function useComboGroup(groupId: string | null | undefined, opts?: { poll?: boolean }) {
  const poll = opts?.poll === true
  return useQuery<ComboGroup | null>({
    queryKey: ['december-deals', 'group', groupId],
    enabled: !!groupId,
    staleTime: 0,
    retry: 1,
    refetchInterval: (query) => {
      const data = query.state.data as ComboGroup | null | undefined
      return poll && data?.status === 'HOLDING' ? 1500 : false
    },
    queryFn: async () => {
      const res = await fetchWithAuth(
        `/travioghana/checkout/combo/${encodeURIComponent(groupId!)}`,
      )
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(payload.message || `Request failed (${res.status})`)
      const data = payload.data ?? payload
      return (data.group ?? null) as ComboGroup | null
    },
  })
}

export interface ComboPaypalApproval {
  status?: string
  orderStatus?: string | null
  approvalUrl?: string | null
}

export function useComboPaypalApproval(groupId: string | null | undefined) {
  return useQuery<ComboPaypalApproval>({
    queryKey: ['december-deals', 'combo-paypal-approval', groupId],
    enabled: !!groupId,
    staleTime: 0,
    retry: 1,
    queryFn: async () => {
      const res = await fetchWithAuth(
        `/travioghana/checkout/combo/paypal/approval/${encodeURIComponent(groupId!)}`,
      )
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(payload.message || `Request failed (${res.status})`)
      return (payload.data ?? payload) as ComboPaypalApproval
    },
  })
}

export function useCaptureComboPaypal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { orderId: string; groupId: string }) => {
      const res = await fetchWithAuth('/travioghana/checkout/combo/paypal/capture', {
        method: 'POST',
        body: JSON.stringify(input),
      })
      return readJson<Record<string, unknown>>(res, 'Could not confirm the PayPal payment')
    },
    onSuccess: (_data, variables) => {
      if (!variables.groupId) return
      queryClient.invalidateQueries({ queryKey: ['december-deals', 'group', variables.groupId] })
      queryClient.invalidateQueries({
        queryKey: ['december-deals', 'combo-paypal-approval', variables.groupId],
      })
    },
  })
}

export function useReleaseCombo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (groupId: string) => {
      const res = await fetchWithAuth(
        `/travioghana/checkout/combo/${encodeURIComponent(groupId)}/release`,
        { method: 'POST', body: JSON.stringify({}) },
      )
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(payload.message || `Request failed (${res.status})`)
      return payload.data
    },
    onSuccess: (_data, groupId) => {
      queryClient.invalidateQueries({ queryKey: ['december-deals', 'group', groupId] })
    },
  })
}
