import { ConflictException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import type { UgcWorkflowService } from '../ugc-workflow/ugc-workflow.service';
import type { InstagramHashtagFetcher } from './instagram-hashtag-fetcher';
import { IngestionService } from './ingestion.service';

type PrismaMock = {
  ingestionRun: {
    create: jest.Mock;
    update: jest.Mock;
    findMany: jest.Mock;
  };
};

type WorkflowMock = {
  createCandidate: jest.Mock;
};

type FetcherMock = {
  fetchByHashtag: jest.Mock;
};

function createPrismaMock(): PrismaMock {
  return {
    ingestionRun: {
      create: jest.fn().mockResolvedValue({ id: 'run-1' }),
      update: jest.fn().mockResolvedValue(undefined),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
}

describe('IngestionService', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      INGESTION_ENABLED: 'true',
      INGESTION_HASHTAGS: 'abudhabi, visitabudhabi',
      INGESTION_BATCH_SIZE: '5',
      INGESTION_POLL_MS: '60000',
    };
    jest.clearAllMocks();
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  function createSubject() {
    const prisma = createPrismaMock();
    const workflow: WorkflowMock = {
      createCandidate: jest.fn(),
    };
    const fetcher: FetcherMock = {
      fetchByHashtag: jest.fn(),
    };

    const service = new IngestionService(
      prisma as unknown as PrismaService,
      workflow as unknown as UgcWorkflowService,
      fetcher as unknown as InstagramHashtagFetcher,
    );

    return { service, prisma, workflow, fetcher };
  }

  it('polls configured hashtags and dedupes candidate URLs', async () => {
    const { service, prisma, workflow, fetcher } = createSubject();

    fetcher.fetchByHashtag
      .mockResolvedValueOnce({
        posts: [
          {
            sourcePostUrl: 'https://instagram.com/p/AAA111',
            creatorHandle: 'creator1',
            caption: 'First',
          },
          {
            sourcePostUrl: 'https://instagram.com/p/BBB222',
            creatorHandle: 'creator2',
            caption: 'Second',
          },
        ],
        nextCursor: null,
      })
      .mockResolvedValueOnce({
        posts: [
          {
            sourcePostUrl: 'https://instagram.com/p/BBB222',
            creatorHandle: 'creator2',
            caption: 'Duplicate across hashtags',
          },
          {
            sourcePostUrl: 'https://instagram.com/p/CCC333',
            creatorHandle: 'creator3',
            caption: 'Conflicts with existing DB row',
          },
        ],
        nextCursor: null,
      });

    workflow.createCandidate.mockImplementation(
      async (input: { sourcePostUrl: string }) => {
        if (input.sourcePostUrl.endsWith('/CCC333')) {
          throw new ConflictException('Candidate already exists');
        }
        return { permissionId: 'perm-id', status: 'DISCOVERED' };
      },
    );

    const run = await service.processNow();

    expect(fetcher.fetchByHashtag).toHaveBeenNthCalledWith(1, 'abudhabi', 5);
    expect(fetcher.fetchByHashtag).toHaveBeenNthCalledWith(
      2,
      'visitabudhabi',
      5,
    );

    expect(workflow.createCandidate).toHaveBeenCalledTimes(3);
    expect(workflow.createCandidate).toHaveBeenNthCalledWith(1, {
      sourcePostUrl: 'https://instagram.com/p/AAA111',
      creatorHandle: 'creator1',
      matchedHashtag: '#abudhabi',
      caption: 'First',
    });
    expect(workflow.createCandidate).toHaveBeenNthCalledWith(2, {
      sourcePostUrl: 'https://instagram.com/p/BBB222',
      creatorHandle: 'creator2',
      matchedHashtag: '#abudhabi',
      caption: 'Second',
    });
    expect(workflow.createCandidate).toHaveBeenNthCalledWith(3, {
      sourcePostUrl: 'https://instagram.com/p/CCC333',
      creatorHandle: 'creator3',
      matchedHashtag: '#visitabudhabi',
      caption: 'Conflicts with existing DB row',
    });

    expect(prisma.ingestionRun.create).toHaveBeenCalledTimes(1);
    expect(prisma.ingestionRun.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'run-1' },
        data: expect.objectContaining({
          status: 'COMPLETED',
          fetchedCount: 4,
          insertedCount: 2,
          duplicateCount: 2,
        }),
      }),
    );

    expect(run).toEqual(
      expect.objectContaining({
        status: 'COMPLETED',
        fetchedCount: 4,
        insertedCount: 2,
        duplicateCount: 2,
      }),
    );
  });

  it('returns skipped status when ingestion is disabled', async () => {
    process.env.INGESTION_ENABLED = 'false';
    const { service, prisma, fetcher } = createSubject();

    const run = await service.processNow();

    expect(run).toEqual(
      expect.objectContaining({
        status: 'SKIPPED',
        fetchedCount: 0,
        insertedCount: 0,
        duplicateCount: 0,
      }),
    );
    expect(prisma.ingestionRun.create).not.toHaveBeenCalled();
    expect(fetcher.fetchByHashtag).not.toHaveBeenCalled();
  });

  it('fetches debug hashtag posts without creating candidates', async () => {
    const { service, workflow, fetcher } = createSubject();
    fetcher.fetchByHashtag.mockResolvedValue({
      posts: [
        {
          sourcePostUrl: 'https://instagram.com/p/POST111',
          creatorHandle: 'creator1',
          caption: 'First',
        },
      ],
      nextCursor: 'cursor-after-111',
    });

    const result = await service.fetchDebugPosts(
      '#AbuDhabi',
      1,
      'cursor-before-111',
    );

    expect(fetcher.fetchByHashtag).toHaveBeenCalledWith(
      'abudhabi',
      1,
      'cursor-before-111',
    );
    expect(workflow.createCandidate).not.toHaveBeenCalled();
    expect(result).toEqual(
      expect.objectContaining({
        hashtag: '#abudhabi',
        limit: 1,
        count: 1,
        nextCursor: 'cursor-after-111',
      }),
    );
  });
});
