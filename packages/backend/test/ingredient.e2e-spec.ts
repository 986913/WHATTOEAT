import { Test, TestingModule } from '@nestjs/testing';
import {
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import * as request from 'supertest';
import { IngredientController } from '../src/ingredient/ingredient.controller';
import { IngredientService } from '../src/ingredient/ingredient.service';
import { WINSTON_MODULE_NEST_PROVIDER } from 'nest-winston';
import { JwtAuthenticationGuard } from '../src/guards/jwt.guard';

const mockIngredientService = {
  findAll: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
};

// non-admin user; AdminGuard is NOT overridden so it really runs
const mockJwtGuard = {
  canActivate: jest.fn((context: ExecutionContext) => {
    const req = context.switchToHttp().getRequest<{ user?: unknown }>();
    req.user = { userID: 7, userNAME: 'alice', roles: [], isAdmin: false };
    return true;
  }),
};

const mockLogger = {
  log: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
  debug: jest.fn(),
  verbose: jest.fn(),
};

describe('IngredientController (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [IngredientController],
      providers: [
        { provide: IngredientService, useValue: mockIngredientService },
        { provide: WINSTON_MODULE_NEST_PROVIDER, useValue: mockLogger },
      ],
    })
      .overrideGuard(JwtAuthenticationGuard)
      .useValue(mockJwtGuard)
      .compile();

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => jest.clearAllMocks());

  it('PUT /ingredients/1 -> 403 for non-admin', async () => {
    await request(app.getHttpServer())
      .put('/ingredients/1')
      .send({ name: 'X' })
      .expect(403);
    expect(mockIngredientService.update).not.toHaveBeenCalled();
  });

  it('DELETE /ingredients/1 -> 403 for non-admin', async () => {
    await request(app.getHttpServer()).delete('/ingredients/1').expect(403);
    expect(mockIngredientService.remove).not.toHaveBeenCalled();
  });

  it('POST /ingredients -> 201 and service receives non-admin actor', async () => {
    mockIngredientService.create.mockResolvedValue({
      id: 1,
      name: 'Bacon',
      tags: [],
      reviewedAt: null,
    });
    await request(app.getHttpServer())
      .post('/ingredients')
      .send({ name: 'Bacon' })
      .expect(201);
    expect(mockIngredientService.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Bacon' }),
      { userId: 7, username: 'alice', isAdmin: false },
    );
  });
});
