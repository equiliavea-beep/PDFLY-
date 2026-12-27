export enum PaymentStatus {
  PENDING = 'PENDING',
  VERIFIED = 'VERIFIED',
  SUCCESS = 'SUCCESS',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
}

export enum ChargeMode {
  ADD_ON = 'ADD_ON', // Frais ajoutés au montant
  DEDUCTED = 'DEDUCTED', // Frais déduits du montant
}

export enum PaymentType {
  SUBSCRIPTION = 'SUBSCRIPTION',
  TOP_UP = 'TOP_UP',
  WALLET_TRANSFER = 'WALLET_TRANSFER',
}