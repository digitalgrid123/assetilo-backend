import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('countries')
@Index(['isoCode'], { unique: true })
export class Country {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 2, unique: true })
  isoCode: string;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 10 })
  flag: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('states')
@Index(['countryCode', 'isoCode'], { unique: true })
export class State {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 10 })
  isoCode: string;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 2 })
  countryCode: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('cities')
@Index(['countryCode', 'stateCode', 'name'], { unique: true })
export class City {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 2 })
  countryCode: string;

  @Column({ length: 10 })
  stateCode: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
