package com.operator.transport.auto.inventory.model;

/**
 * OPES AUTO M05 Six-Bucket Stock Segregation Model.
 * Matches auto_inventory.stock_bucket.bucket_type CHECK constraint in V7.
 */
public enum StockBucketType {
    SELLABLE,
    RESERVED,
    IN_TRANSIT,
    QUARANTINE,
    DAMAGED,
    OFFLINE_ALLOCATED
}
