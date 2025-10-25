import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  DeleteDateColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  VersionColumn,
} from 'typeorm';
import { TodoList } from '../../todo_list/entities/todo_list.entity';
import { SyncMapping } from '../../synchronization/entities/sync_mapping.entity';

@Entity()
export class TodoItem {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  title: string;

  @Column({ nullable: true })
  description: string;

  @Column({ default: false })
  done: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date | null;

  @VersionColumn()
  version: number;

  @ManyToOne(() => TodoList, (todoList) => todoList.todoItems)
  @JoinColumn({ name: 'todoListId' })
  todoList?: TodoList;

  @Column()
  todoListId: number;

  @OneToMany(() => SyncMapping, (syncRegister) => syncRegister.todoItem, {
    cascade: ['soft-remove'],
  })
  syncRegisters?: SyncMapping[];
}
