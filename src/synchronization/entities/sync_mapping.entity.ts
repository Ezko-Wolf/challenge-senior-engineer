import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { TodoList } from '../../todo_list/entities/todo_list.entity';
import { TodoItem } from '../../todo_item/entities/todo_item.entity';

@Entity()
@Index(['todoListId', 'externalSystem'], { unique: true })
@Index(['todoItemId', 'externalSystem'], { unique: true })
@Index(['externalSystem', 'externalId'], { unique: true })
export class SyncMapping {
  @PrimaryGeneratedColumn()
  id: number;

  // Relation with TodoList (nullable because it can be a TodoItem)
  @ManyToOne(() => TodoList, (todoList) => todoList.syncRegisters, {
    nullable: true,
  })
  @JoinColumn({ name: 'todoListId' })
  todoList?: TodoList;

  @Column({ nullable: true })
  todoListId: number | null;

  // Relation with TodoItem (nullable because it can be a TodoList)
  @ManyToOne(() => TodoItem, (todoItem) => todoItem.syncRegisters, {
    nullable: true,
  })
  @JoinColumn({ name: 'todoItemId' })
  todoItem?: TodoItem;

  @Column({ nullable: true })
  todoItemId: number | null;

  @Column({ default: 'external-api' })
  externalSystem: string; // Allows multiple systems in the future

  @Column()
  externalId: string;

  @Column({ type: 'varchar', nullable: true })
  checkSync: string | null; // MD5 hash del estado de la entidad

  @Column({ type: 'timestamp' })
  lastSyncedAt: Date;

  @Column({ default: 'synced' })
  syncStatus: 'synced' | 'pending' | 'error' | 'conflict';

  @Column({ type: 'text', nullable: true })
  errorMessage: string | null;

  @Column({ default: 0 })
  retryCount: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date | null;
}
