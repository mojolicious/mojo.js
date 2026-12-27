import type {Route} from './route.ts';

/**
 * Router plan class, contains everything needed to dispatch a request.
 */
export class Plan {
  /**
   * Route the request ends at.
   */
  endpoint: Route | undefined = undefined;
  /**
   * Captured and default values for every route on the way to the endpoint.
   */
  steps: Record<string, any>[] = [];
  /**
   * Steps that have an action to run.
   */
  stops: boolean[] = [];

  /**
   * Render path for the endpoint, with values that override the captured ones.
   */
  render(values: Record<string, any> = {}): {path: string; websocket: boolean} {
    const merged = [...this.steps, values].reduce((result, current) => Object.assign(result, current), {});

    const {endpoint} = this;
    if (endpoint === undefined) return {path: '', websocket: false};

    return {path: endpoint.render(merged), websocket: endpoint.hasWebSocket()};
  }
}
