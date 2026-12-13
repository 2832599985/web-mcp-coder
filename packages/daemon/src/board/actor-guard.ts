import { type BoardActorRole, WmcError, isReadOnlyBoardRole } from '@wmc/shared';

/**
 * 调用方显式声明了只读角色时，拒绝改文件、认领任务、改任务状态等写操作（403）。
 * 只看自报的角色、不看身份名称；它防的是协作中的误操作，挡不住故意绕过的调用方。
 */
export function assertWritableBoardActor(
  actor: string | null | undefined,
  actorRole: BoardActorRole | null | undefined,
): void {
  if (!isReadOnlyBoardRole(actorRole)) {
    return;
  }
  const trimmed = actor?.trim() ?? '';
  throw new WmcError(
    'PERMISSION_DENIED',
    `只读角色${trimmed.length > 0 ? ` "${trimmed}" ` : ''}不能改文件、认领任务或修改任务状态`,
    {
      statusCode: 403,
      details: {
        actor: trimmed,
        actorRole: 'readonly',
        reason: 'READONLY_ACTOR_RESTRICTED',
      },
    },
  );
}
