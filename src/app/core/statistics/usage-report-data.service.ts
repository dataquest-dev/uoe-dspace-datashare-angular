import { Injectable } from '@angular/core';
import {
  Observable,
  OperatorFunction,
} from 'rxjs';
import { map } from 'rxjs/operators';

import { FollowLinkConfig } from '../../shared/utils/follow-link-config.model';
import { RemoteDataBuildService } from '../cache/builders/remote-data-build.service';
import { RequestParam } from '../cache/models/request-param.model';
import { ObjectCacheService } from '../cache/object-cache.service';
import { IdentifiableDataService } from '../data/base/identifiable-data.service';
import {
  SearchData,
  SearchDataImpl,
} from '../data/base/search-data';
import { FindListOptions } from '../data/find-list-options.model';
import { PaginatedList } from '../data/paginated-list.model';
import { RemoteData } from '../data/remote-data';
import { RequestService } from '../data/request.service';
import { HALEndpointService } from '../shared/hal-endpoint.service';
import { getFirstCompletedRemoteData } from '../shared/operators';
import { UsageReport } from './models/usage-report.model';

/**
 * Emit the payload of the first completed response, or error when that response failed. Waiting for a successful
 * response only would leave the statistics pages loading forever when the REST API fails or times out.
 */
const getFirstCompletedPayloadOrError = <T>(): OperatorFunction<RemoteData<T>, T> =>
  (source: Observable<RemoteData<T>>) => source.pipe(
    getFirstCompletedRemoteData(),
    map((rd: RemoteData<T>) => {
      if (rd.hasFailed) {
        throw new Error(rd.errorMessage);
      }
      return rd.payload;
    }),
  );

/**
 * A service to retrieve {@link UsageReport}s from the REST API
 */
@Injectable({ providedIn: 'root' })
export class UsageReportDataService extends IdentifiableDataService<UsageReport> implements SearchData<UsageReport> {
  private searchData: SearchDataImpl<UsageReport>;

  constructor(
    protected requestService: RequestService,
    protected rdbService: RemoteDataBuildService,
    protected halService: HALEndpointService,
    protected objectCache: ObjectCacheService,
  ) {
    super('usagereports', requestService, rdbService, objectCache, halService);

    this.searchData = new SearchDataImpl(this.linkPath, requestService, rdbService, objectCache, halService, this.responseMsToLive);
  }

  getStatistic(scope: string, type: string): Observable<UsageReport> {
    return this.findById(`${scope}_${type}`).pipe(
      getFirstCompletedPayloadOrError(),
    );
  }

  searchStatistics(uri: string, page: number, size: number): Observable<UsageReport[]> {
    return this.searchBy('object', {
      searchParams: [
        new RequestParam('uri', uri),
      ],
      currentPage: page,
      elementsPerPage: size,
    }, true, false).pipe(
      getFirstCompletedPayloadOrError(),
      map((list) => list.page),
    );
  }

  /**
   * Retrieve one page of the points of a usage report that the server pages (see {@link UsageReport#pointsPage}).
   *
   * @param report          the usage report, as first retrieved
   * @param currentPage     the page to retrieve, starting at 1
   * @param elementsPerPage the number of points per page
   */
  getStatisticPage(report: UsageReport, currentPage: number, elementsPerPage: number): Observable<RemoteData<UsageReport>> {
    const href = this.buildHrefFromFindOptions(report._links.self.href, { currentPage, elementsPerPage });
    return this.findByHref(href).pipe(
      getFirstCompletedRemoteData(),
    );
  }

  public searchBy(searchMethod: string, options?: FindListOptions, useCachedVersionIfAvailable?: boolean, reRequestOnStale?: boolean, ...linksToFollow: FollowLinkConfig<UsageReport>[]): Observable<RemoteData<PaginatedList<UsageReport>>> {
    return this.searchData.searchBy(searchMethod, options, useCachedVersionIfAvailable, reRequestOnStale, ...linksToFollow);
  }
}
