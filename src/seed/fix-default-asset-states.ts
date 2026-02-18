// src/seed/fix-default-asset-states.ts
import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { AssetState } from '../global-attributes/entities/asset-state.entity';

const DEFAULT_STATE_NAMES = [
  'In use',
  'Available',
  'Damaged',
  'Lost/Missing',
  'In repair',
  'Leased',
];

@Injectable()
export class FixDefaultAssetStatesService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(AssetState)
    private assetStateRepository: Repository<AssetState>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const result = await this.assetStateRepository.update(
      { name: In(DEFAULT_STATE_NAMES), isDefault: false },
      { isDefault: true },
    );
    if ((result.affected ?? 0) > 0) {
      console.log(
        `[Fix] ✓ Marked ${result.affected} existing asset states as default`,
      );
    }
  }
}
