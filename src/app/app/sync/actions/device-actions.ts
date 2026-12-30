import type { Actions, ServerActions } from "../../actions/actions";
import type { SaveResult } from "../../tasks/actions/save-result";
import type { StoredTask } from "../../tasks/store/task-state";
import type { Device } from "../device";
import { Copy } from "./copy";
import { listActionsOn, tagActionsOn } from "./lists";
import { taskActionsOn } from "./tasks";

/** All changes, made on the device. The few that only the server can do go there. */
export function deviceActions(
  device: Device,
  server: ServerActions,
  taskNow: (id: string) => StoredTask | undefined,
  timeZone: () => string,
): Actions {
  const copy = new Copy(device);

  /** The server has to know everything that was done here before, and this device what the server did. */
  const onServer =
    <Input extends unknown[]>(act: (...input: Input) => Promise<SaveResult>) =>
    async (...input: Input): Promise<SaveResult> => {
      await device.sync();
      if (device.getView().waiting.some(({ answered }) => !answered)) throw new Error("There is no connection to the server");
      const result = await act(...input);
      await device.sync();
      return result;
    };

  return {
    ...listActionsOn(copy),
    ...tagActionsOn(copy),
    ...taskActionsOn(copy, taskNow, timeZone),
    deleteTaskForGood: onServer(server.deleteTaskForGood),
    deleteListForGood: onServer(server.deleteListForGood),
    emptyTrash: onServer(server.emptyTrash),
  };
}
