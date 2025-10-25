import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  OneToMany,
  DeleteDateColumn,
  CreateDateColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import { TodoItem } from '../../todo_item/entities/todo_item.entity';
import { SyncMapping } from '../../synchronization/entities/sync_mapping.entity';

@Entity()
export class TodoList {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date | null;

  @VersionColumn()
  version: number;

  @OneToMany(() => TodoItem, (todoItem) => todoItem.todoList, {
    cascade: ['soft-remove'],
  })
  todoItems?: TodoItem[];

  @OneToMany(() => SyncMapping, (syncRegister) => syncRegister.todoList, {
    cascade: ['soft-remove'],
  })
  syncRegisters?: SyncMapping[];
}
