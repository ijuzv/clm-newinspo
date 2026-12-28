import { Controller, Get, Param, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { GuidesService } from './guides.service.js';

@Controller('guides')
export class GuidesController {
  constructor(private readonly guides: GuidesService) {}

  @Get('collections')
  collections(
    @Session() session: UserSession,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.guides.collections(session, {
      q,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Get('collections/:collectionSlug/:articleSlug')
  article(
    @Session() session: UserSession,
    @Param('collectionSlug') collectionSlug: string,
    @Param('articleSlug') articleSlug: string,
  ) {
    return this.guides.article(session, collectionSlug, articleSlug);
  }

  @Get('collections/:collectionSlug')
  articles(
    @Session() session: UserSession,
    @Param('collectionSlug') collectionSlug: string,
  ) {
    return this.guides.articles(session, collectionSlug);
  }
}
