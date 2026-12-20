import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { MealPrepController } from '../src/meal-prep/meal-prep.controller';
import { MealPrepService } from '../src/meal-prep/meal-prep.service';
import { JwtAuthenticationGuard } from '../src/guards/jwt.guard';

const mockService = {
  getStates: jest.fn(),
  roll: jest.fn(),
  confirmMeal: jest.fn(),
  setEnabled: jest.fn(),
};

let isAdmin = true;
const mockJwtGuard = {
  canActivate: jest.fn((context) => {
    const req = context.switchToHttp().getRequest();
    req.user = { userID: 1, userNAME: 'testuser', roles: [], isAdmin };
    return true;
  }),
};

describe('MealPrepController (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MealPrepController],
      providers: [{ provide: MealPrepService, useValue: mockService }],
    })
      // the real AdminGuard stays in place
      .overrideGuard(JwtAuthenticationGuard)
      .useValue(mockJwtGuard)
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    isAdmin = true;
  });

  describe('non-admin', () => {
    beforeEach(() => {
      isAdmin = false;
    });

    it.each([
      ['get', '/api/v1/meal-prep/weeks/2026-12-21', undefined],
      ['post', '/api/v1/meal-prep/roll', { weekStart: '2026-12-21' }],
      ['put', '/api/v1/meal-prep/weeks/2026-12-21/meal', { mealId: 1 }],
      ['put', '/api/v1/meal-prep/weeks/2026-12-21/enabled', { enabled: false }],
    ])('%s %s -> 403', async (method, url, body) => {
      const r = request(app.getHttpServer())[method as 'get'](url);
      const res = await (body ? r.send(body) : r);
      expect(res.status).toBe(403);
      expect(mockService.getStates).not.toHaveBeenCalled();
      expect(mockService.roll).not.toHaveBeenCalled();
      expect(mockService.confirmMeal).not.toHaveBeenCalled();
      expect(mockService.setEnabled).not.toHaveBeenCalled();
    });
  });

  describe('admin', () => {
    it('PUT weeks/:weekStart/meal rejects a non-Monday with 400', async () => {
      await request(app.getHttpServer())
        .put('/api/v1/meal-prep/weeks/2026-12-22/meal')
        .send({ mealId: 1 })
        .expect(400);
      expect(mockService.confirmMeal).not.toHaveBeenCalled();
    });

    it('PUT weeks/:weekStart/enabled calls the service', async () => {
      mockService.setEnabled.mockResolvedValue({ enabled: false, meal: null });
      const res = await request(app.getHttpServer())
        .put('/api/v1/meal-prep/weeks/2026-12-21/enabled')
        .send({ enabled: false })
        .expect(200);
      expect(res.body).toEqual({ enabled: false, meal: null });
      expect(mockService.setEnabled).toHaveBeenCalledWith(
        1,
        '2026-12-21',
        false,
        undefined,
      );
    });

    it('PUT weeks/:weekStart/meal passes mealId and today', async () => {
      mockService.confirmMeal.mockResolvedValue({ enabled: true, meal: null });
      await request(app.getHttpServer())
        .put('/api/v1/meal-prep/weeks/2026-12-21/meal')
        .send({ mealId: 5, today: '2026-12-21' })
        .expect(200);
      expect(mockService.confirmMeal).toHaveBeenCalledWith(
        1,
        '2026-12-21',
        5,
        '2026-12-21',
      );
    });

    it('POST roll rejects a non-Monday weekStart with 400', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/meal-prep/roll')
        .send({ weekStart: '2026-12-22' })
        .expect(400);
    });

    it('POST roll returns the rolled meal', async () => {
      mockService.roll.mockResolvedValue({ meal: { id: 3 } });
      const res = await request(app.getHttpServer())
        .post('/api/v1/meal-prep/roll')
        .send({ weekStart: '2026-12-21', excludeMealId: 2 })
        .expect(201);
      expect(res.body).toEqual({ meal: { id: 3 } });
      expect(mockService.roll).toHaveBeenCalledWith(1, '2026-12-21', 2);
    });

    it('GET weeks/:weekStart returns the state', async () => {
      mockService.getStates.mockResolvedValue(
        new Map([['2026-12-21', { enabled: true, meal: null }]]),
      );
      const res = await request(app.getHttpServer())
        .get('/api/v1/meal-prep/weeks/2026-12-21')
        .expect(200);
      expect(res.body).toEqual({ enabled: true, meal: null });
      expect(mockService.getStates).toHaveBeenCalledWith(1, ['2026-12-21']);
    });
  });
});
