import { Test, TestingModule } from '@nestjs/testing';
import { ConflictResolutionService } from '../services/conflict_resolution.service';

describe('ConflictResolutionService', () => {
  let service: ConflictResolutionService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ConflictResolutionService],
    }).compile();

    service = module.get<ConflictResolutionService>(ConflictResolutionService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('resolveConflict', () => {
    it('should return "use_external" when external is newer', () => {
      const local = {
        updated_at: new Date('2024-01-01T10:00:00Z'),
      };
      const external = {
        updated_at: new Date('2024-01-01T12:00:00Z'),
      };

      const result = service.resolveConflict(local, external);

      expect(result).toBe('use_external');
    });

    it('should return "keep_local" when local is newer', () => {
      const local = {
        updated_at: new Date('2024-01-01T12:00:00Z'),
      };
      const external = {
        updated_at: new Date('2024-01-01T10:00:00Z'),
      };

      const result = service.resolveConflict(local, external);

      expect(result).toBe('keep_local');
    });

    it('should return "keep_local" when timestamps are equal', () => {
      const timestamp = new Date('2024-01-01T10:00:00Z');
      const local = {
        updated_at: timestamp,
      };
      const external = {
        updated_at: new Date(timestamp),
      };

      const result = service.resolveConflict(local, external);

      expect(result).toBe('keep_local');
    });

    it('should handle string timestamps', () => {
      const local = {
        updated_at: '2024-01-01T10:00:00Z',
      };
      const external = {
        updated_at: '2024-01-01T12:00:00Z',
      };

      const result = service.resolveConflict(local, external);

      expect(result).toBe('use_external');
    });

    it('should return "manual_review" for invalid timestamps', () => {
      const local = {
        updated_at: 'invalid-date',
      };
      const external = {
        updated_at: new Date('2024-01-01T12:00:00Z'),
      };

      const result = service.resolveConflict(local, external);

      expect(result).toBe('manual_review');
    });

    it('should return "manual_review" when both timestamps are invalid', () => {
      const local = {
        updated_at: 'not a date at all',
      };
      const external = {
        updated_at: 'also not a date',
      };

      const result = service.resolveConflict(local, external);

      expect(result).toBe('manual_review');
    });

    it('should handle millisecond differences', () => {
      const local = {
        updated_at: new Date('2024-01-01T10:00:00.000Z'),
      };
      const external = {
        updated_at: new Date('2024-01-01T10:00:00.001Z'),
      };

      const result = service.resolveConflict(local, external);

      expect(result).toBe('use_external');
    });
  });

  describe('hasConflict', () => {
    it('should return true when both modified after last sync', () => {
      const lastSyncedAt = new Date('2024-01-01T10:00:00Z');
      const localUpdatedAt = new Date('2024-01-01T11:00:00Z');
      const externalUpdatedAt = new Date('2024-01-01T12:00:00Z');

      const result = service.hasConflict(
        localUpdatedAt,
        externalUpdatedAt,
        lastSyncedAt,
      );

      expect(result).toBe(true);
    });

    it('should return false when only local modified after last sync', () => {
      const lastSyncedAt = new Date('2024-01-01T10:00:00Z');
      const localUpdatedAt = new Date('2024-01-01T11:00:00Z');
      const externalUpdatedAt = new Date('2024-01-01T09:00:00Z');

      const result = service.hasConflict(
        localUpdatedAt,
        externalUpdatedAt,
        lastSyncedAt,
      );

      expect(result).toBe(false);
    });

    it('should return false when only external modified after last sync', () => {
      const lastSyncedAt = new Date('2024-01-01T10:00:00Z');
      const localUpdatedAt = new Date('2024-01-01T09:00:00Z');
      const externalUpdatedAt = new Date('2024-01-01T11:00:00Z');

      const result = service.hasConflict(
        localUpdatedAt,
        externalUpdatedAt,
        lastSyncedAt,
      );

      expect(result).toBe(false);
    });

    it('should return false when neither modified after last sync', () => {
      const lastSyncedAt = new Date('2024-01-01T10:00:00Z');
      const localUpdatedAt = new Date('2024-01-01T08:00:00Z');
      const externalUpdatedAt = new Date('2024-01-01T09:00:00Z');

      const result = service.hasConflict(
        localUpdatedAt,
        externalUpdatedAt,
        lastSyncedAt,
      );

      expect(result).toBe(false);
    });
  });
});
