import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToMany,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { TypeEntity } from '../../type/entities/type.entity';
import { IngredientEntity } from 'src/ingredient/entities/ingredient.entity';
import { PlanEntity } from '../../plan/entities/plan.entity';
import { UserEntity } from '../../user/entities/user.entity';
import { Cuisine } from 'src/preference/preference.constants';

//@Entity(meals)装饰器告诉 TypeORM：这是一个数据库的表, 表名为meals
@Entity('meals') // 表名为复数
export class MealEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ type: 'text' })
  videoUrl: string; // for cooking instruction

  @Column({ type: 'text' })
  imageUrl: string; // for preview

  // null = not classified yet; null and OTHER always count as "Okay"
  @Column({ type: 'enum', enum: Cuisine, nullable: true })
  cuisine: Cuisine | null;

  // admin-only meal prep pool flag; select:false keeps it out of every existing meal response
  @Column({ name: 'meal_prep', type: 'boolean', default: false, select: false })
  mealPrep: boolean;

  // null = public/system meal, set = private user-created meal
  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'creator_id' })
  creator: UserEntity;

  /*
      @ManyToMany 一个meal可以有多个types:
        第一个参数: 告诉 TypeORM 关联的是哪个实体（这里是 TypeEntity)
        第二个参数: 告诉 TypeORM TypeEntity实体中是通过哪个字段反向关联回来的 (这里是TypeEntity里定义的meals字段）
     */
  @ManyToMany(() => TypeEntity, (type) => type.meals)
  types: TypeEntity[];

  /*
      @ManyToMany 一个meal可以有多个ingredients:
        第一个参数: 告诉 TypeORM 关联的是哪个实体（这里是 IngredientEntity)
        第二个参数: 告诉 TypeORM IngredientEntity实体中是通过哪个字段反向关联回来的 (这里是IngredientEntity里定义的meals字段）
     */
  @ManyToMany(() => IngredientEntity, (type) => type.meals)
  ingredients: IngredientEntity[];

  /*
      @OneToMany 一个meal可以有多个plans:
        第一个参数: 告诉 TypeORM 关联的是哪个实体（这里是 PlanEntity)
        第二个参数: 告诉 TypeORM PlanEntity 实体中是通过哪个字段反向关联回来的 (这里是 PlanEntity 里定义的meal字段）
     */
  @OneToMany(() => PlanEntity, (plan) => plan.meal)
  plans: PlanEntity[];
}
