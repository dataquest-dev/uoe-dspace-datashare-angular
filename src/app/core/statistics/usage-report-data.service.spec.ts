/**
 * The contents of this file are subject to the license and copyright
 * detailed in the LICENSE and NOTICE files at the root of the source
 * tree and available online at
 *
 * http://www.dspace.org/license/
 */

import {
  Observable,
  of as observableOf,
} from 'rxjs';

import {
  createFailedRemoteDataObject,
  createPendingRemoteDataObject,
  createSuccessfulRemoteDataObject,
} from '../../shared/remote-data.utils';
import { createPaginatedList } from '../../shared/testing/utils.test';
import { testSearchDataImplementation } from '../data/base/search-data.spec';
import { RemoteData } from '../data/remote-data';
import { UsageReport } from './models/usage-report.model';
import { UsageReportDataService } from './usage-report-data.service';

describe('UsageReportDataService', () => {
  const reportHref = 'https://rest.api/server/api/statistics/usagereports/site_TotalVisits';
  const report = Object.assign(new UsageReport(), {
    id: 'site_TotalVisits',
    points: [],
    _links: { self: { href: reportHref } },
  });
  const siteHref = 'https://rest.api/server/api/core/sites/site';
  const serverError = 'Internal Server Error';

  let service: UsageReportDataService;

  /**
   * Like the REST API: a pending response first, then the completed one.
   */
  const respond = <T>(completed: RemoteData<T>): Observable<RemoteData<T>> =>
    observableOf(createPendingRemoteDataObject<T>(), completed);

  const expectOnlyError = (done: DoneFn) => ({
    next: () => fail('expected an error instead of a value'),
    error: (error: Error) => {
      expect(error.message).toEqual(serverError);
      done();
    },
    complete: () => fail('expected an error instead of completing'),
  });

  beforeEach(() => {
    service = new UsageReportDataService(null, null, null, null);
  });

  describe('composition', () => {
    const initService = () => new UsageReportDataService(null, null, null, null);
    testSearchDataImplementation(initService);
  });

  describe('getStatisticPage', () => {
    it('should request the zero-based page of the report points by the self link of the report', () => {
      spyOn(service, 'findByHref').and.returnValue(respond(createSuccessfulRemoteDataObject(report)));

      service.getStatisticPage(report, 3, 20).subscribe();

      expect(service.findByHref).toHaveBeenCalledWith(`${reportHref}?page=2&size=20`);
    });

    it('should emit only the completed response', () => {
      const completed = createFailedRemoteDataObject<UsageReport>(serverError, 500);
      spyOn(service, 'findByHref').and.returnValue(respond(completed));
      const emitted = [];

      service.getStatisticPage(report, 2, 10).subscribe((rd) => emitted.push(rd));

      expect(emitted).toEqual([completed]);
    });
  });

  describe('getStatistic', () => {
    it('should emit the report once it was retrieved', () => {
      spyOn(service, 'findById').and.returnValue(respond(createSuccessfulRemoteDataObject(report)));
      const emitted = [];

      service.getStatistic('site', 'TotalVisits').subscribe({
        next: (result) => emitted.push(result),
        error: () => fail('a pending response is not an error'),
      });

      expect(emitted).toEqual([report]);
    });

    it('should error instead of never emitting when the report could not be retrieved', (done) => {
      spyOn(service, 'findById').and.returnValue(respond(createFailedRemoteDataObject(serverError, 500)));

      service.getStatistic('site', 'TotalVisits').subscribe(expectOnlyError(done));
    });
  });

  describe('searchStatistics', () => {
    it('should emit the reports once they were retrieved', () => {
      spyOn(service, 'searchBy').and.returnValue(respond(createSuccessfulRemoteDataObject(createPaginatedList<UsageReport>([report]))));
      const emitted = [];

      service.searchStatistics(siteHref, 0, 10).subscribe({
        next: (result) => emitted.push(result),
        error: () => fail('a pending response is not an error'),
      });

      expect(emitted).toEqual([[report]]);
    });

    it('should error instead of never emitting when the reports could not be retrieved', (done) => {
      spyOn(service, 'searchBy').and.returnValue(respond(createFailedRemoteDataObject(serverError, 500)));

      service.searchStatistics(siteHref, 0, 10).subscribe(expectOnlyError(done));
    });
  });
});
