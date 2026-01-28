import { Asset } from '../../asset/entities/asset.entity';
import { Task } from '../entities/task.entity';
import { PersonActivityLog } from '../entities/person-activity-log.entity';
import { PersonNote } from '../entities/person-note.entity';
import { PersonSummaryDto, PersonDetailsDto } from '../dto/people.dto';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PeopleListResponse {
  message: string;
  people: PersonSummaryDto[];
  pagination: PaginationMeta;
}

export interface PersonDetailsResponse extends PersonDetailsDto {
  lastActivities: Array<{
    date: Date;
    type: string;
    description: string;
    oldValue: string | null;
    newValue: string | null;
    source: string;
  }>;
}

export interface PersonAssetsResponse {
  message: string;
  assets: Asset[] | Record<string, unknown>[];
  pagination?: PaginationMeta;
}

export interface PersonTasksResponse {
  message: string;
  tasks: Task[];
  pagination: PaginationMeta;
}

export interface PersonActivityLogsResponse {
  message: string;
  logs: PersonActivityLog[];
  pagination: PaginationMeta;
}

export interface PersonNotesResponse {
  message: string;
  notes: PersonNote[];
  pagination: PaginationMeta;
}
