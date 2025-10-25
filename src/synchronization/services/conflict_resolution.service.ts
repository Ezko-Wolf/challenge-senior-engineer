import { Injectable, Logger } from '@nestjs/common';

/**
 * Conflict resolution strategy: Last-Write-Wins (LWW)
 *
 * When the same entity is modified both locally and externally,
 * we resolve the conflict by comparing timestamps and keeping
 * the most recent version.
 */
@Injectable()
export class ConflictResolutionService {
  private readonly logger = new Logger(ConflictResolutionService.name);

  /**
   * Resolve conflict between local and external versions of an entity
   * using Last-Write-Wins strategy based on updated_at timestamps
   *
   * @param local - Local version of the entity
   * @param external - External version of the entity
   * @returns Resolution decision: 'keep_local', 'use_external', or 'manual_review'
   */
  resolveConflict<
    TLocal extends { updated_at: string | Date },
    TExternal extends { updated_at: string | Date },
  >(
    local: TLocal,
    external: TExternal,
  ): 'keep_local' | 'use_external' | 'manual_review' {
    const localTime = this.parseTimestamp(local.updated_at);
    const externalTime = this.parseTimestamp(external.updated_at);

    // If timestamps are invalid, require manual review
    if (!localTime || !externalTime) {
      this.logger.warn('Invalid timestamps detected, requires manual review', {
        localTimestamp: local.updated_at,
        externalTimestamp: external.updated_at,
      });
      return 'manual_review';
    }

    // Compare timestamps
    if (externalTime > localTime) {
      this.logger.debug('External version is newer, using external', {
        externalTime: externalTime.toISOString(),
        localTime: localTime.toISOString(),
        diff: externalTime.getTime() - localTime.getTime(),
      });
      return 'use_external';
    } else if (localTime > externalTime) {
      this.logger.debug('Local version is newer, keeping local', {
        localTime: localTime.toISOString(),
        externalTime: externalTime.toISOString(),
        diff: localTime.getTime() - externalTime.getTime(),
      });
      return 'keep_local';
    } else {
      // Same timestamp, no actual conflict
      this.logger.debug('Timestamps are equal, no conflict detected', {
        timestamp: localTime.toISOString(),
      });
      return 'keep_local';
    }
  }

  /**
   * Parse a timestamp (string or Date) into a Date object
   * Returns null if the timestamp is invalid
   */
  private parseTimestamp(timestamp: string | Date): Date | null {
    try {
      const date = new Date(timestamp);

      // Check if date is valid
      if (isNaN(date.getTime())) {
        return null;
      }

      return date;
    } catch {
      return null;
    }
  }

  /**
   * Check if there's a conflict between local and external versions
   * A conflict exists when both have been modified since last sync
   *
   * @param localUpdatedAt - Local entity's updated_at timestamp
   * @param externalUpdatedAt - External entity's updated_at timestamp
   * @param lastSyncedAt - When the entity was last synchronized
   * @returns true if there's a conflict
   */
  hasConflict(
    localUpdatedAt: Date,
    externalUpdatedAt: Date,
    lastSyncedAt: Date,
  ): boolean {
    // Both modified after last sync = conflict
    const localModifiedAfterSync = localUpdatedAt > lastSyncedAt;
    const externalModifiedAfterSync = externalUpdatedAt > lastSyncedAt;

    const conflict = localModifiedAfterSync && externalModifiedAfterSync;

    if (conflict) {
      this.logger.warn(
        'Conflict detected: both versions modified since last sync',
        {
          localUpdatedAt: localUpdatedAt.toISOString(),
          externalUpdatedAt: externalUpdatedAt.toISOString(),
          lastSyncedAt: lastSyncedAt.toISOString(),
        },
      );
    }

    return conflict;
  }
}
