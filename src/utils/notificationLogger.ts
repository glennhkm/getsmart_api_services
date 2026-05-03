type Channel = "IN_APP" | "EMAIL";
type Status = "SUCCESS" | "FAILED";

const tag = (channel: Channel, status: Status) =>
  `[NOTIF | ${channel}] ${status === "SUCCESS" ? "✅" : "❌"} ${status}`;

export const logInAppSuccess = (userId: string, type: string): void => {
  console.log(
    `${tag("IN_APP", "SUCCESS")} | type=${type} | userId=${userId}`,
  );
};

export const logInAppFailure = (userId: string, type: string, err: unknown): void => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(
    `${tag("IN_APP", "FAILED")} | type=${type} | userId=${userId} | error=${msg}`,
  );
};

export const logEmailSuccess = (userId: string, type: string, email: string): void => {
  console.log(
    `${tag("EMAIL", "SUCCESS")} | type=${type} | userId=${userId} | to=${email}`,
  );
};

export const logEmailFailure = (userId: string, type: string, email: string, err: unknown): void => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(
    `${tag("EMAIL", "FAILED")} | type=${type} | userId=${userId} | to=${email} | error=${msg}`,
  );
};

export const logEmailSkipped = (userId: string, type: string): void => {
  console.warn(
    `${tag("EMAIL", "FAILED")} | type=${type} | userId=${userId} | reason=user_not_found`,
  );
};
