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
import { TodoList } from '../todo_lists/todo_list.entity';
import { TodoItem } from '../todo_item/todo_item.entity';

@Entity()
@Index(['todoListId', 'externalSystem'], { unique: true })
@Index(['todoItemId', 'externalSystem'], { unique: true })
@Index(['externalSystem', 'externalId'], { unique: true })
export class SyncRegister {
  @PrimaryGeneratedColumn()
  id: number;

  // Relación con TodoList (nullable porque puede ser un TodoItem)
  @ManyToOne(() => TodoList, (todoList) => todoList.syncRegisters, {
    nullable: true,
  })
  @JoinColumn({ name: 'todoListId' })
  todoList?: TodoList;

  @Column({ nullable: true })
  todoListId: number | null;

  // Relación con TodoItem (nullable porque puede ser un TodoList)
  @ManyToOne(() => TodoItem, (todoItem) => todoItem.syncRegisters, {
    nullable: true,
  })
  @JoinColumn({ name: 'todoItemId' })
  todoItem?: TodoItem;

  @Column({ nullable: true })
  todoItemId: number | null;

  @Column({ default: 'external-api' })
  externalSystem: string; // Permite múltiples sistemas en el futuro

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
