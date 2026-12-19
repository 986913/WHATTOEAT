import { Test, TestingModule } from '@nestjs/testing';
import {
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import * as request from 'supertest';
import { PreferenceController } from '../src/preference/preference.controller';
import { PreferenceService } from '../src/preference/preference.service';
import { PreferenceSyncService } from '../src/preference/preference-sync.service';
import { JwtAuthenticationGuard } from '../src/guards/jwt.guard';

const mockPrefs = { getOptions: jest.fn(), getMine: jest.fn() };
const mockSync = {
  update: jest.fn(),
  hide: jest.fn(),
  unhide: jest.fn(),
  previewCount: jest.fn(),
};
const mockJwtGuard = {
  canActivate: jest.fn((context: ExecutionContext) => {
    const req = context.switchToHttp().getRequest<{ user?: unknown }>();
    req.user = { userID: 7, userNAME: 'testuser', roles: [], isAdmin: false };
    return true;
  }),
};

const body = {
  dietType: 'vegan',
  avoidTags: ['pork'],
};

describe('PreferenceController (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PreferenceController],
      providers: [
        { provide: PreferenceService, useValue: mockPrefs },
        { provide: PreferenceSyncService, useValue: mockSync },
      ],
    })
      .overrideGuard(JwtAuthenticationGuard)
      .useValue(mockJwtGuard)
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => jest.clearAllMocks());

  it('GET options', async () => {
    mockPrefs.getOptions.mockReturnValue({ tags: [] });
    await request(app.getHttpServer())
      .get('/api/v1/preferences/options')
      .expect(200, { tags: [] });
  });

  it('GET me uses the user id', async () => {
    mockPrefs.getMine.mockResolvedValue({ dietType: 'none' });
    await request(app.getHttpServer())
      .get('/api/v1/preferences/me')
      .expect(200);
    expect(mockPrefs.getMine).toHaveBeenCalledWith(7);
  });

  it('PUT me calls update', async () => {
    mockSync.update.mockResolvedValue({ preferences: {}, sync: {} });
    await request(app.getHttpServer())
      .put('/api/v1/preferences/me')
      .send(body)
      .expect(200);
    expect(mockSync.update).toHaveBeenCalledWith(7, body);
  });

  it('PUT me rejects unknown tags with 400', async () => {
    await request(app.getHttpServer())
      .put('/api/v1/preferences/me')
      .send({ ...body, avoidTags: ['bacon'] })
      .expect(400);
    expect(mockSync.update).not.toHaveBeenCalled();
  });

  it('PUT me rejects cuisines: null with 400', async () => {
    await request(app.getHttpServer())
      .put('/api/v1/preferences/me')
      .send({ ...body, cuisines: null })
      .expect(400);
    expect(mockSync.update).not.toHaveBeenCalled();
  });

  it('POST hide', async () => {
    mockSync.hide.mockResolvedValue({ preferences: {}, sync: {} });
    await request(app.getHttpServer())
      .post('/api/v1/preferences/me/hidden-meals/5')
      .expect(201);
    expect(mockSync.hide).toHaveBeenCalledWith(7, 5, undefined);
  });

  it('POST hide passes the client date', async () => {
    mockSync.hide.mockResolvedValue({ preferences: {}, sync: {} });
    await request(app.getHttpServer())
      .post('/api/v1/preferences/me/hidden-meals/5')
      .send({ today: '2026-12-12' })
      .expect(201);
    expect(mockSync.hide).toHaveBeenCalledWith(7, 5, '2026-12-12');
  });

  it('POST hide rejects a malformed date with 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/preferences/me/hidden-meals/5')
      .send({ today: '12/12/2026' })
      .expect(400);
    expect(mockSync.hide).not.toHaveBeenCalled();
  });

  it('PUT me accepts the client date and rejects a malformed one', async () => {
    mockSync.update.mockResolvedValue({ preferences: {}, sync: {} });
    await request(app.getHttpServer())
      .put('/api/v1/preferences/me')
      .send({ ...body, today: '2026-12-12' })
      .expect(200);
    expect(mockSync.update).toHaveBeenCalledWith(7, {
      ...body,
      today: '2026-12-12',
    });
    await request(app.getHttpServer())
      .put('/api/v1/preferences/me')
      .send({ ...body, today: 'yesterday' })
      .expect(400);
    expect(mockSync.update).toHaveBeenCalledTimes(1);
  });

  it('DELETE unhide', async () => {
    mockSync.unhide.mockResolvedValue({ preferences: {} });
    await request(app.getHttpServer())
      .delete('/api/v1/preferences/me/hidden-meals/5')
      .expect(200);
    expect(mockSync.unhide).toHaveBeenCalledWith(7, 5);
  });

  it('POST preview-count', async () => {
    mockSync.previewCount.mockResolvedValue({ total: 3, byType: {} });
    await request(app.getHttpServer())
      .post('/api/v1/preferences/preview-count')
      .send(body)
      .expect(201);
    expect(mockSync.previewCount).toHaveBeenCalledWith(7, body);
  });
});
