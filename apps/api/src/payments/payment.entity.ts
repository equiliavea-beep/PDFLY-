import { Entity, Column, Index } from '@nestjs/common';

@Entity()
export class Payment {
  @Index()
  @Column({ type: 'uuid', default: 'gen_random_uuid()' })
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64, unique: true })
  reference: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  planId: string;

  @Column({ type: 'varchar', length: 100 })
  sasPayPaymentId: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: decimal;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  fee: decimal;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  netAmount: decimal;

  @Column({ type: 'varchar', length: 3 })
  currency: string;

  @Column({ type: 'varchar', length: 20 })
  status: string;

  @Column({ type: 'varchar', length: 20 })
  chargeMode: string;

  @Column({ type: 'varchar', length: 2 })
  country: string;

  @Column({ type: 'varchar', length: 50 })
  network: string;

  @Column({ type: 'varchar', length: 20 })
  msisdn: string;

  @Column({ type: 'timestamp', nullable: true })
  verifiedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  activatedAt: Date;

  @Column({ type: 'timestamp' })
  createdAt: Date;

  @Column({ type: 'timestamp' })
  updatedAt: Date;
}