import type { BusinessModel } from '../../../core/server/utils/businessModel'

/** Starting points for the Connect page. A business edits one before saving; nothing here is required. */
export interface BusinessTemplate {
  key: string
  name: string
  blurb: string
  model: BusinessModel
}

export const BUSINESS_TEMPLATES: BusinessTemplate[] = [
  {
    key: 'marketplace',
    name: 'Marketplace',
    blurb: 'Buyers and sellers meet; you earn on each sale.',
    model: {
      valueEvent: 'order_paid',
      actors: [
        {
          type: 'buyer',
          role: 'demand',
          label: 'Buyers',
          stages: [
            { name: 'signed_up', kind: 'signup', label: 'Signed up' },
            { name: 'checkout_started', kind: 'activate', label: 'Started a checkout' },
            { name: 'order_paid', kind: 'value', label: 'Paid an order' },
            { name: 'repeat_order', kind: 'repeat', label: 'Paid again' },
          ],
        },
        {
          type: 'seller',
          role: 'supply',
          label: 'Sellers',
          stages: [
            { name: 'store_opened', kind: 'signup', label: 'Opened a store' },
            { name: 'product_listed', kind: 'activate', label: 'Listed a product' },
            { name: 'sale', kind: 'value', label: 'Made a sale' },
          ],
        },
      ],
    },
  },
  {
    key: 'store',
    name: 'Online store',
    blurb: 'One shop, its own products, customers who order.',
    model: {
      valueEvent: 'order_paid',
      actors: [
        {
          type: 'customer',
          role: 'demand',
          label: 'Customers',
          stages: [
            { name: 'visited', kind: 'visit', label: 'Visited' },
            { name: 'cart_added', kind: 'activate', label: 'Added to cart' },
            { name: 'order_paid', kind: 'value', label: 'Paid an order' },
            { name: 'repeat_order', kind: 'repeat', label: 'Ordered again' },
          ],
        },
      ],
    },
  },
  {
    key: 'delivery',
    name: 'Delivery service',
    blurb: 'Senders book deliveries, riders carry them.',
    model: {
      valueEvent: 'delivery_completed',
      actors: [
        {
          type: 'sender',
          role: 'demand',
          label: 'Senders',
          stages: [
            { name: 'signed_up', kind: 'signup', label: 'Signed up' },
            { name: 'quote_requested', kind: 'activate', label: 'Asked for a quote' },
            { name: 'delivery_completed', kind: 'value', label: 'Delivery completed' },
            { name: 'repeat_delivery', kind: 'repeat', label: 'Booked again' },
          ],
        },
        {
          type: 'rider',
          role: 'supply',
          label: 'Riders',
          stages: [
            { name: 'rider_applied', kind: 'signup', label: 'Applied' },
            { name: 'rider_verified', kind: 'activate', label: 'Verified' },
            { name: 'first_trip', kind: 'value', label: 'First trip' },
          ],
        },
      ],
    },
  },
  {
    key: 'software',
    name: 'Software or app',
    blurb: 'People sign up, use it, and pay to keep using it.',
    model: {
      valueEvent: 'subscribed',
      actors: [
        {
          type: 'user',
          role: 'user',
          label: 'Users',
          stages: [
            { name: 'signed_up', kind: 'signup', label: 'Signed up' },
            { name: 'activated', kind: 'activate', label: 'Did the key action' },
            { name: 'subscribed', kind: 'value', label: 'Started paying' },
            { name: 'renewed', kind: 'repeat', label: 'Renewed' },
            { name: 'invited', kind: 'refer', label: 'Invited someone' },
          ],
        },
      ],
    },
  },
  {
    key: 'services',
    name: 'Services or bookings',
    blurb: 'Clients enquire, book and come back.',
    model: {
      valueEvent: 'booking_paid',
      actors: [
        {
          type: 'client',
          role: 'demand',
          label: 'Clients',
          stages: [
            { name: 'enquired', kind: 'signup', label: 'Enquired' },
            { name: 'booking_paid', kind: 'value', label: 'Paid a booking' },
            { name: 'rebooked', kind: 'repeat', label: 'Booked again' },
          ],
        },
      ],
    },
  },
]
