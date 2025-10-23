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
import { TodoItem } from '../todo_item/todo_item.entity';
import { SyncRegister } from '../sync/sync_register.entity';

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

  @OneToMany(() => SyncRegister, (syncRegister) => syncRegister.todoList, {
    cascade: ['soft-remove'],
  })
  syncRegisters?: SyncRegister[];
}
