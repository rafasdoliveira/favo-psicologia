import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common'
import { blockListQuerySchema, blockPreviewSchema, blockSchema, validate } from '@favo/shared'
import type { BlockData, BlockListQuery, BlockPreviewData } from '@favo/shared'
import { Auth, type AuthContext } from '../auth/access-token.guard'
import { SchemaValidationPipe } from '../common/schema-validation.pipe'
import { ScheduleBlocksService } from './schedule-blocks.service'

@Controller('schedule-blocks')
export class ScheduleBlocksController {
  constructor(private readonly blocks: ScheduleBlocksService) {}

  @Get()
  list(@Auth() auth: AuthContext, @Query(new SchemaValidationPipe((query) => validate(blockListQuerySchema, query))) query: BlockListQuery) {
    return this.blocks.list(auth.accountId, query)
  }

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  preview(@Auth() auth: AuthContext, @Body(new SchemaValidationPipe((body) => validate(blockPreviewSchema, body))) body: BlockPreviewData) {
    return this.blocks.preview(auth.accountId, body)
  }

  @Post()
  create(@Auth() auth: AuthContext, @Body(new SchemaValidationPipe((body) => validate(blockSchema, body))) body: BlockData) {
    return this.blocks.create(auth.accountId, body)
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.blocks.remove(auth.accountId, id)
  }
}
